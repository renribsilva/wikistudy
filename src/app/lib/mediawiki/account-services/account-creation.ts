import "server-only";

import { and, eq, isNull, lte, or, sql } from "drizzle-orm";
import { db } from "@/app/lib/database/db";
import {
  mediawikiAccountCreationLocks,
  mediawikiAccountPending,
} from "@/app/lib/database/schema";
import {
  buildCookieHeader,
  extractCookieHeader,
  isTimeoutOrAbortError,
  MW_API_URL,
  parseMediaWikiJsonResponse,
  USER_AGENT,
} from "@/app/lib/mediawiki/mw-http";
import { verifyMediaWikiCredentials } from "@/app/lib/mediawiki/mw-auth";
import { decryptMwPassword } from "@/app/lib/mediawiki/pw-crypto";
import {
  findPendingAccountByUserId,
  persistPendingStatusOrThrow,
  type PreparedMwAccount,
  recordPendingStatusBestEffort,
  resolveValidatedPreparedAccount,
  updatePendingAccountUsernameInDb,
} from "@/app/lib/mediawiki/pending-account";
import {
  fetchMediaWikiUserId,
  grantSysopGroupToColab,
  isExplicitCreationRejection,
  isUsernameAlreadyExistsError,
  loginBureaucratSession,
  lookupMediaWikiUser,
  resolveCanonicalUsername,
} from "@/app/lib/mediawiki/mw-create-account-api";
import { LeaseGuard } from "../classes-types";
import { STALE_CREATING_MS } from "../times";
import { DistributedLockLostError } from "../lock-lease/classes-types";
import { createRequestSignal } from "./helpers";

export type CreatedMwAccount = {
  username: string;
  password: string;
  mwUserId: number | null;
  alreadyVerified?: boolean;
  recovered?: boolean;
};

export type CreateMwAccountResult =
  | { ok: true; account: CreatedMwAccount }
  | { ok: false; status: number; error: string; details?: unknown };

export const inFlightAccountCreations = new Map<
  string,
  Promise<CreateMwAccountResult>
>();

function parseFencingToken(candidate: unknown): bigint | null {
  if (typeof candidate === "bigint") {
    return candidate > BigInt(0) ? candidate : null;
  }

  if (typeof candidate === "number") {
    if (!Number.isSafeInteger(candidate) || candidate <= 0) {
      return null;
    }
    return BigInt(candidate);
  }

  if (typeof candidate === "string") {
    const trimmed = candidate.trim();
    if (!/^\d+$/.test(trimmed)) {
      return null;
    }
    try {
      const parsed = BigInt(trimmed);
      return parsed > BigInt(0) ? parsed : null;
    } catch {
      return null;
    }
  }

  return null;
}

function extractSnapshotFencingToken(snapshot: unknown): bigint | null {
  if (!snapshot || typeof snapshot !== "object") {
    return null;
  }
  const record = snapshot as {
    fencingToken?: unknown;
    leaseFencingToken?: unknown;
    lockFencingToken?: unknown;
  };
  return parseFencingToken(
    record.fencingToken ?? record.leaseFencingToken ?? record.lockFencingToken,
  );
}

async function reconcilePendingAccountAsCreatedInTx(
  userId: string,
  username: string,
  lease: LeaseGuard,
): Promise<void> {
  lease.throwIfLostLocally();

  await db.transaction(async (tx) => {
    lease.throwIfLostLocally();

    const lockRows = await tx
      .select({
        fencingToken: mediawikiAccountCreationLocks.fencingToken,
      })
      .from(mediawikiAccountCreationLocks)
      .where(
        and(
          eq(mediawikiAccountCreationLocks.userId, userId),
          sql`${mediawikiAccountCreationLocks.expiresAt} > now()`,
        ),
      )
      .for("update")
      .limit(1);

    lease.throwIfLostLocally();

    const activeToken = parseFencingToken(lockRows[0]?.fencingToken);
    if (!activeToken || activeToken !== lease.fencingToken) {
      throw new DistributedLockLostError();
    }

    const updatedRows = await tx
      .update(mediawikiAccountPending)
      .set({
        mwUsername: username,
        status: "CREATED",
        lastFencingToken: lease.fencingToken,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(mediawikiAccountPending.userId, userId),
          or(
            isNull(mediawikiAccountPending.lastFencingToken),
            lte(mediawikiAccountPending.lastFencingToken, lease.fencingToken),
          ),
        ),
      )
      .returning({ userId: mediawikiAccountPending.userId });

    if (updatedRows.length === 0) {
      throw new DistributedLockLostError();
    }
  });
}

async function runExternalWithLease<T>(
  lease: LeaseGuard,
  operation: () => Promise<T>,
  options?: { confirmDbBefore?: boolean; confirmDbAfter?: boolean },
): Promise<T> {
  lease.throwIfLostLocally();
  if (options?.confirmDbBefore) {
    await lease.assertActiveInDb();
  }

  try {
    const result = await operation();
    lease.throwIfLostLocally();
    if (options?.confirmDbAfter) {
      await lease.assertActiveInDb();
    }
    return result;
  } catch (err) {
    if (err instanceof DistributedLockLostError || lease.signal.aborted) {
      throw new DistributedLockLostError();
    }
    lease.throwIfLostLocally();
    throw err;
  }
}

async function fetchMediaWikiUserIdBestEffort(
  username: string,
  lease: LeaseGuard,
): Promise<number | null> {
  try {
    return await runExternalWithLease(
      lease,
      () => fetchMediaWikiUserId(username, lease.signal),
      { confirmDbAfter: true },
    );
  } catch (err) {
    if (err instanceof DistributedLockLostError || lease.signal.aborted) {
      throw new DistributedLockLostError();
    }
    console.warn(
      "[MediaWiki] Falha não bloqueante ao obter mwUserId; prosseguindo com null:",
      {
        username,
        fencingToken: lease.fencingToken.toString(),
        error: err instanceof Error ? err.message : String(err),
      },
    );
    return null;
  }
}

function isStaleCreatingSnapshot(
  snapshot: unknown,
  currentFencingToken?: bigint,
): boolean {
  if (!snapshot || typeof snapshot !== "object") {
    return false;
  }
  const record = snapshot as {
    status?: unknown;
    updatedAt?: unknown;
    createdAt?: unknown;
  };
  if (record.status !== "CREATING") {
    return false;
  }

  const snapshotToken = extractSnapshotFencingToken(snapshot);
  if (
    snapshotToken !== null &&
    currentFencingToken !== undefined &&
    currentFencingToken > snapshotToken
  ) {
    return true;
  }

  const rawDate = record.updatedAt ?? record.createdAt;
  if (!rawDate) {
    return false;
  }

  const timestamp =
    rawDate instanceof Date
      ? rawDate.getTime()
      : typeof rawDate === "string" || typeof rawDate === "number"
        ? new Date(rawDate).getTime()
        : Number.NaN;

  if (Number.isNaN(timestamp)) {
    return false;
  }

  return Date.now() - timestamp >= STALE_CREATING_MS;
}

function hasMissingLocalCredentialsSnapshot(snapshot: unknown): boolean {
  if (!snapshot || typeof snapshot !== "object") {
    return false;
  }
  const record = snapshot as {
    status?: unknown;
    mwUsername?: unknown;
    mwPasswordEncrypted?: unknown;
  };
  const hasUsername =
    typeof record.mwUsername === "string" &&
    record.mwUsername.trim().length > 0;
  const hasEncryptedPassword =
    typeof record.mwPasswordEncrypted === "string" &&
    record.mwPasswordEncrypted.trim().length > 0;

  return (
    (record.status === "CREATED" || record.status === "UNKNOWN") &&
    (!hasUsername || !hasEncryptedPassword)
  );
}

function normalizeMediaWikiUsernameForComparison(username: string): string {
  const collapsed = username.trim().replace(/_/g, " ").replace(/\s+/g, " ");
  if (!collapsed) {
    return "";
  }
  return collapsed.charAt(0).toUpperCase() + collapsed.slice(1);
}

function extractSnapshotMwUserId(snapshot: unknown): number | null {
  if (!snapshot || typeof snapshot !== "object") {
    return null;
  }
  const record = snapshot as { mwUserId?: unknown; mw_user_id?: unknown };
  const candidate = record.mwUserId ?? record.mw_user_id;
  if (
    typeof candidate === "number" &&
    Number.isSafeInteger(candidate) &&
    candidate > 0
  ) {
    return candidate;
  }
  if (typeof candidate === "string") {
    const trimmed = candidate.trim();
    if (/^\d+$/.test(trimmed)) {
      const parsed = Number(trimmed);
      if (Number.isSafeInteger(parsed) && parsed > 0) {
        return parsed;
      }
    }
  }
  return null;
}

export async function executeMediaWikiAccountCreation(
  userId: string,
  lease: LeaseGuard,
  preparedAccount?: PreparedMwAccount,
): Promise<CreateMwAccountResult> {
  lease.throwIfLostLocally();
  await lease.assertActiveInDb();

  const pendingSnapshot = await runExternalWithLease(
    lease,
    () => findPendingAccountByUserId(userId),
    { confirmDbAfter: true },
  );

  const snapshotFencingToken = extractSnapshotFencingToken(pendingSnapshot);
  const missingLocalCredentials =
    hasMissingLocalCredentialsSnapshot(pendingSnapshot);
  const shouldReconcile =
    Boolean(pendingSnapshot) &&
    (pendingSnapshot?.status === "UNKNOWN" ||
      pendingSnapshot?.status === "CREATED" ||
      isStaleCreatingSnapshot(pendingSnapshot, lease.fencingToken));

  let requestedUsername = "";
  let password = "";

  if (!shouldReconcile) {
    const prepared: PreparedMwAccount = await runExternalWithLease(
      lease,
      () => resolveValidatedPreparedAccount(userId, lease, preparedAccount),
      { confirmDbAfter: true },
    );

    if (prepared.ok === false) {
      await recordPendingStatusBestEffort(
        userId,
        "FAILED",
        lease,
        "prepared_account_invalid",
      );
      return {
        ok: false,
        status: prepared.status,
        error: prepared.error,
      };
    }

    requestedUsername = prepared.username;
    password = prepared.password;
  } else {
    let fallbackUsername: string | undefined;
    if (
      typeof pendingSnapshot?.mwUsername === "string" &&
      pendingSnapshot.mwUsername.trim().length > 0
    ) {
      fallbackUsername = pendingSnapshot.mwUsername.trim();
    }

    try {
      const resolved = await runExternalWithLease(
        lease,
        () => resolveValidatedPreparedAccount(userId, lease, preparedAccount),
        { confirmDbAfter: true },
      );
      if (resolved.ok) {
        requestedUsername = resolved.username;
        password = resolved.password;
      }
    } catch (resolveErr) {
      if (resolveErr instanceof DistributedLockLostError) {
        throw resolveErr;
      }
      console.warn(
        "[MediaWiki] Falha ao resolver credencial local durante reconciliação; prosseguindo com verificação externa:",
        {
          userId,
          fencingToken: lease.fencingToken.toString(),
          error:
            resolveErr instanceof Error
              ? resolveErr.message
              : String(resolveErr),
        },
      );
    }

    const candidateUsernameForLookup = requestedUsername || fallbackUsername;
    // Use candidateUsernameForLookup para consultas/logs sem tratar credencial não confirmada como válida.
    void candidateUsernameForLookup;
  }

  if (shouldReconcile && pendingSnapshot) {
    const sourceStatus = String(pendingSnapshot.status ?? "UNKNOWN");
    const persistedUsername =
      typeof pendingSnapshot.mwUsername === "string" &&
      pendingSnapshot.mwUsername.trim().length > 0
        ? pendingSnapshot.mwUsername.trim()
        : undefined;
    const encryptedPendingPassword =
      typeof pendingSnapshot.mwPasswordEncrypted === "string" &&
      pendingSnapshot.mwPasswordEncrypted.trim().length > 0
        ? pendingSnapshot.mwPasswordEncrypted
        : undefined;

    let persistedPassword: string | null = null;
    if (encryptedPendingPassword) {
      try {
        persistedPassword = decryptMwPassword(encryptedPendingPassword);
      } catch (decryptErr) {
        console.warn(
          "[MediaWiki] Falha ao descriptografar senha pendente na reconciliação:",
          {
            userId,
            persistedUsername,
            error:
              decryptErr instanceof Error
                ? decryptErr.message
                : String(decryptErr),
          },
        );
        persistedPassword = null;
      }
    }

    try {
      if (persistedUsername && persistedPassword) {
        const priorAuthCheck = await runExternalWithLease(
          lease,
          () =>
            verifyMediaWikiCredentials(
              persistedUsername,
              persistedPassword!,
              lease.signal,
            ),
          { confirmDbAfter: true },
        );

        if (priorAuthCheck.ok) {
          console.info(
            `[MediaWiki] Conta anterior reconciliada com credencial própria a partir de estado ${sourceStatus}:`,
            {
              userId,
              username: persistedUsername,
              fencingToken: lease.fencingToken.toString(),
              snapshotFencingToken: snapshotFencingToken?.toString() ?? null,
            },
          );
          await reconcilePendingAccountAsCreatedInTx(
            userId,
            persistedUsername,
            lease,
          );

          const mwUserId = await fetchMediaWikiUserIdBestEffort(
            persistedUsername,
            lease,
          );

          return {
            ok: true,
            account: {
              username: persistedUsername,
              password: persistedPassword,
              mwUserId,
              alreadyVerified: true,
            },
          };
        }
      }

      if (requestedUsername && password) {
        const currentAuthCheck = await runExternalWithLease(
          lease,
          () =>
            verifyMediaWikiCredentials(
              requestedUsername,
              password,
              lease.signal,
            ),
          { confirmDbAfter: true },
        );

        if (currentAuthCheck.ok) {
          console.info(
            `[MediaWiki] Conta da preparação atual reconciliada a partir de estado ${sourceStatus}:`,
            {
              userId,
              username: requestedUsername,
              fencingToken: lease.fencingToken.toString(),
              snapshotFencingToken: snapshotFencingToken?.toString() ?? null,
            },
          );
          await reconcilePendingAccountAsCreatedInTx(
            userId,
            requestedUsername,
            lease,
          );

          const mwUserId = await fetchMediaWikiUserIdBestEffort(
            requestedUsername,
            lease,
          );

          return {
            ok: true,
            account: {
              username: requestedUsername,
              password,
              mwUserId,
              alreadyVerified: true,
            },
          };
        }
      }

      const candidates = Array.from(
        new Set(
          [persistedUsername, requestedUsername].filter(
            (v): v is string => typeof v === "string" && v.trim().length > 0,
          ),
        ),
      );

      const normalizedPersistedUsername = persistedUsername
        ? normalizeMediaWikiUsernameForComparison(persistedUsername)
        : "";
      const priorMwUserId = extractSnapshotMwUserId(pendingSnapshot);

      for (const candidate of candidates) {
        const lookup = await runExternalWithLease(
          lease,
          () => lookupMediaWikiUser(candidate, lease.signal),
          { confirmDbAfter: true },
        );

        if (lookup.status === "inconclusive") {
          console.warn(
            "[MediaWiki] Consulta de existência inconclusiva durante reconciliação; bloqueando nova criação:",
            {
              userId,
              candidate,
              sourceStatus,
              reason: lookup.error,
              fencingToken: lease.fencingToken.toString(),
            },
          );

          return {
            ok: false,
            status: 502,
            error:
              "Não foi possível confirmar se a conta já existe no MediaWiki antes de prosseguir com a criação.",
            details: {
              username: candidate,
              sourceStatus,
              reason: "user_lookup_inconclusive",
              lookupError: lookup.error,
            },
          };
        }

        if (lookup.status === "found") {
          const mwUserId = lookup.userId;
          const normalizedCandidate =
            normalizeMediaWikiUsernameForComparison(candidate);
          const isPriorOperationUser =
            (Boolean(normalizedPersistedUsername) &&
              normalizedCandidate === normalizedPersistedUsername) ||
            (priorMwUserId !== null &&
              mwUserId !== null &&
              mwUserId === priorMwUserId);

          if (isPriorOperationUser && sourceStatus === "CREATED") {
            lease.throwIfLostLocally();
            await lease.assertActiveInDb();
            await persistPendingStatusOrThrow(userId, "CREATED", lease);
          }

          console.warn(
            "[MediaWiki] Conta encontrada no MediaWiki sem credencial correspondente autenticável; bloqueando criação duplicada:",
            {
              userId,
              candidate,
              normalizedCandidate,
              mwUserId,
              priorMwUserId,
              sourceStatus,
              missingLocalCredentials,
              hasPersistedPassword: Boolean(persistedPassword),
              fencingToken: lease.fencingToken.toString(),
              snapshotFencingToken: snapshotFencingToken?.toString() ?? null,
            },
          );

          return {
            ok: false,
            status: 409,
            error: isPriorOperationUser
              ? "A conta já existe no MediaWiki a partir de tentativa anterior, mas não há credencial válida daquela tentativa para concluir a vinculação."
              : `O nome de usuário "${candidate}" já existe no MediaWiki e não pode ser reivindicado sem credencial válida.`,
            details: {
              username: candidate,
              mwUserId,
              sourceStatus,
              reason: isPriorOperationUser
                ? "prior_account_missing_valid_local_credentials"
                : "external_account_exists_unverified",
            },
          };
        }
      }

      if (!password) {
        return {
          ok: false,
          status: 500,
          error:
            "Falha ao recuperar credenciais locais para concluir a reconciliação da conta MediaWiki.",
        };
      }
    } finally {
      persistedPassword = null;
    }
  }

  const cookieJar = new Map<string, string>();

  const authSession = await runExternalWithLease(
    lease,
    () => loginBureaucratSession(cookieJar, lease.signal),
    { confirmDbAfter: true },
  );

  if (authSession.ok === false) {
    if (authSession.status === 500) {
      await recordPendingStatusBestEffort(
        userId,
        "FAILED",
        lease,
        "bureaucrat_env_missing",
      );
    }
    return {
      ok: false,
      status: authSession.status,
      error: authSession.error,
      details: authSession.details,
    };
  }

  const authedCookieHeader = buildCookieHeader(cookieJar);

  const tokenUrl = new URL(MW_API_URL);
  tokenUrl.searchParams.set("action", "query");
  tokenUrl.searchParams.set("meta", "tokens");
  tokenUrl.searchParams.set("type", "createaccount");
  tokenUrl.searchParams.set("format", "json");
  tokenUrl.searchParams.set("formatversion", "2");

  lease.throwIfLostLocally();

  let tokenRes: Response;
  try {
    tokenRes = await fetch(tokenUrl.toString(), {
      method: "GET",
      headers: {
        "User-Agent": USER_AGENT,
        ...(authedCookieHeader ? { Cookie: authedCookieHeader } : {}),
      },
      cache: "no-store",
      signal: createRequestSignal(lease.signal),
    });
  } catch (fetchErr) {
    if (lease.signal.aborted) {
      throw new DistributedLockLostError();
    }
    lease.throwIfLostLocally();
    const isTimeout = isTimeoutOrAbortError(fetchErr);
    return {
      ok: false,
      status: isTimeout ? 504 : 502,
      error: isTimeout
        ? "Tempo limite esgotado ao obter token no MediaWiki."
        : "Falha de rede ao comunicar com o MediaWiki para obter token.",
    };
  }

  lease.throwIfLostLocally();
  extractCookieHeader(tokenRes, cookieJar);

  if (!tokenRes.ok) {
    return {
      ok: false,
      status: 502,
      error: `Falha ao obter token no MediaWiki (HTTP ${tokenRes.status}).`,
    };
  }

  const parsedToken = await runExternalWithLease(
    lease,
    () =>
      parseMediaWikiJsonResponse(tokenRes, "obter token de criação de conta"),
    { confirmDbAfter: true },
  );

  if (!parsedToken.ok) {
    return {
      ok: false,
      status: 502,
      error: parsedToken.error,
    };
  }

  const tokenData = parsedToken.data as {
    query?: { tokens?: { createaccounttoken?: string } };
  };

  const createToken: string | undefined =
    tokenData?.query?.tokens?.createaccounttoken;

  if (!createToken) {
    console.warn("[MediaWiki] createaccounttoken ausente na resposta da API", {
      userId,
      username: requestedUsername,
    });
    await recordPendingStatusBestEffort(
      userId,
      "FAILED",
      lease,
      "missing_createaccounttoken",
    );
    return {
      ok: false,
      status: 400,
      error: "Não foi possível obter token de criação de conta.",
    };
  }

  lease.throwIfLostLocally();
  await lease.assertActiveInDb();
  await persistPendingStatusOrThrow(userId, "CREATING", lease);

  const formBody = new URLSearchParams({
    action: "createaccount",
    username: requestedUsername,
    password,
    retype: password,
    createtoken: createToken,
    createreturnurl: "https://mediawikistudy.onrender.com/",
    format: "json",
    formatversion: "2",
  });

  const currentCookieHeader = buildCookieHeader(cookieJar);

  lease.throwIfLostLocally();

  let createRes: Response;
  try {
    createRes = await fetch(MW_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": USER_AGENT,
        ...(currentCookieHeader ? { Cookie: currentCookieHeader } : {}),
      },
      body: formBody.toString(),
      cache: "no-store",
      signal: createRequestSignal(lease.signal),
    });
  } catch (fetchErr) {
    if (lease.signal.aborted) {
      await recordPendingStatusBestEffort(
        userId,
        "UNKNOWN",
        lease,
        "createaccount_fetch_aborted",
      );
      throw new DistributedLockLostError();
    }
    lease.throwIfLostLocally();
    await recordPendingStatusBestEffort(
      userId,
      "UNKNOWN",
      lease,
      "createaccount_fetch_error",
    );
    const isTimeout = isTimeoutOrAbortError(fetchErr);
    if (isTimeout) {
      console.warn(
        "[MediaWiki] Timeout ambíguo em action=createaccount; estado marcado como UNKNOWN e credencial preservada:",
        {
          userId,
          username: requestedUsername,
          fencingToken: lease.fencingToken.toString(),
        },
      );
    }
    return {
      ok: false,
      status: isTimeout ? 504 : 502,
      error: isTimeout
        ? "Tempo limite esgotado ao criar conta no MediaWiki. A credencial pendente foi mantida para nova tentativa."
        : "Falha de rede ao comunicar com o MediaWiki na criação da conta.",
    };
  }

  if (lease.signal.aborted) {
    await recordPendingStatusBestEffort(
      userId,
      "UNKNOWN",
      lease,
      "createaccount_after_fetch_aborted",
    );
    throw new DistributedLockLostError();
  }
  lease.throwIfLostLocally();
  extractCookieHeader(createRes, cookieJar);

  if (!createRes.ok) {
    const isPreExecutionRejection =
      createRes.status === 400 ||
      createRes.status === 401 ||
      createRes.status === 403 ||
      createRes.status === 404 ||
      createRes.status === 405;

    if (isPreExecutionRejection) {
      await recordPendingStatusBestEffort(
        userId,
        "FAILED",
        lease,
        `createaccount_http_${createRes.status}`,
      );
      return {
        ok: false,
        status: createRes.status,
        error: `Criação de conta rejeitada pelo MediaWiki (HTTP ${createRes.status}).`,
      };
    }

    await recordPendingStatusBestEffort(
      userId,
      "UNKNOWN",
      lease,
      `createaccount_http_${createRes.status}`,
    );
    return {
      ok: false,
      status: 502,
      error: `Falha ao criar conta no MediaWiki (HTTP ${createRes.status}).`,
    };
  }

  let parsedCreate: Awaited<ReturnType<typeof parseMediaWikiJsonResponse>>;
  try {
    parsedCreate = await parseMediaWikiJsonResponse(
      createRes,
      "criar conta na wiki",
    );
  } catch (err) {
    await recordPendingStatusBestEffort(
      userId,
      "UNKNOWN",
      lease,
      "createaccount_parse_failed",
    );

    if (lease.signal.aborted) {
      throw new DistributedLockLostError();
    }

    lease.throwIfLostLocally();

    console.error(
      "[MediaWiki] Falha ao interpretar resposta de createaccount; resultado considerado ambíguo:",
      {
        userId,
        username: requestedUsername,
        fencingToken: lease.fencingToken.toString(),
        err,
      },
    );

    return {
      ok: false,
      status: 502,
      error:
        "Não foi possível confirmar o resultado da criação da conta no MediaWiki. A operação será reconciliada na próxima tentativa.",
    };
  }

  if (lease.signal.aborted) {
    await recordPendingStatusBestEffort(
      userId,
      "UNKNOWN",
      lease,
      "createaccount_parse_aborted",
    );
    throw new DistributedLockLostError();
  }
  lease.throwIfLostLocally();
  await lease.assertActiveInDb();

  if (!parsedCreate.ok) {
    await recordPendingStatusBestEffort(
      userId,
      "UNKNOWN",
      lease,
      "createaccount_parse_failed",
    );
    return {
      ok: false,
      status: 502,
      error: parsedCreate.error,
    };
  }

  const createData = parsedCreate.data as {
    createaccount?: {
      status?: string;
      message?: string;
      messagecode?: string;
      code?: string;
      username?: string;
      userid?: number | null;
    };
  };

  const status = createData?.createaccount?.status;
  const resolvedUsername = resolveCanonicalUsername(
    createData?.createaccount?.username,
    requestedUsername,
  );

  if (status === "PASS") {
    lease.throwIfLostLocally();
    await lease.assertActiveInDb();
    await updatePendingAccountUsernameInDb(userId, resolvedUsername, lease);

    lease.throwIfLostLocally();
    await lease.assertActiveInDb();
    await persistPendingStatusOrThrow(userId, "CREATED", lease);

    const apiUserId =
      typeof createData?.createaccount?.userid === "number"
        ? createData.createaccount.userid
        : null;

    const mwUserId =
      apiUserId ??
      (await fetchMediaWikiUserIdBestEffort(resolvedUsername, lease));

    const sysopGrant = await runExternalWithLease(
      lease,
      () => grantSysopGroupToColab(resolvedUsername, cookieJar, lease.signal),
      { confirmDbBefore: true, confirmDbAfter: true },
    );

    if (sysopGrant.ok === false) {
      return {
        ok: false,
        status: 502,
        error: sysopGrant.error,
        details: sysopGrant.details,
      };
    }

    lease.throwIfLostLocally();
    await lease.assertActiveInDb();
    return {
      ok: true,
      account: {
        username: resolvedUsername,
        password,
        mwUserId,
      },
    };
  }

  if (isUsernameAlreadyExistsError(createData?.createaccount)) {
    const verified = await runExternalWithLease(
      lease,
      () =>
        verifyMediaWikiCredentials(resolvedUsername, password, lease.signal),
      { confirmDbAfter: true },
    );

    if (verified.ok) {
      await reconcilePendingAccountAsCreatedInTx(
        userId,
        resolvedUsername,
        lease,
      );

      const mwUserId = await fetchMediaWikiUserIdBestEffort(
        resolvedUsername,
        lease,
      );

      return {
        ok: true,
        account: {
          username: resolvedUsername,
          password,
          mwUserId,
          alreadyVerified: true,
        },
      };
    }

    const latestPending = await runExternalWithLease(
      lease,
      () => findPendingAccountByUserId(userId),
      { confirmDbAfter: true },
    );

    const isPriorAttemptUsername =
      typeof latestPending?.mwUsername === "string" &&
      normalizeMediaWikiUsernameForComparison(latestPending.mwUsername) ===
        normalizeMediaWikiUsernameForComparison(resolvedUsername);

    if (isPriorAttemptUsername) {
      await recordPendingStatusBestEffort(
        userId,
        "UNKNOWN",
        lease,
        "prior_attempt_username_conflict_unverified",
      );
      return {
        ok: false,
        status: 409,
        error: `O nome de usuário "${resolvedUsername}" já existe no MediaWiki a partir de tentativa anterior, mas a credencial atual não corresponde à conta.`,
        details: {
          username: resolvedUsername,
          reason: "prior_account_credential_mismatch",
          mwResponse: createData,
        },
      };
    }

    await recordPendingStatusBestEffort(
      userId,
      "FAILED",
      lease,
      "username_already_exists_unverified",
    );
    return {
      ok: false,
      status: 409,
      error: `O nome de usuário "${resolvedUsername}" já está em uso no MediaWiki.`,
      details: {
        username: resolvedUsername,
        reason: "username_already_exists_unverified",
        mwResponse: createData,
      },
    };
  }

  if (isExplicitCreationRejection(createData?.createaccount)) {
    await recordPendingStatusBestEffort(
      userId,
      "FAILED",
      lease,
      "explicit_creation_rejection",
    );
    return {
      ok: false,
      status: 400,
      error:
        createData?.createaccount?.message ??
        "Criação de conta rejeitada pelo MediaWiki.",
      details: createData,
    };
  }

  await recordPendingStatusBestEffort(
    userId,
    "UNKNOWN",
    lease,
    "unhandled_createaccount_response",
  );
  return {
    ok: false,
    status: 502,
    error:
      createData?.createaccount?.message ??
      "Resposta inesperada do MediaWiki ao criar conta.",
    details: createData,
  };
}
