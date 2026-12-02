import {
  MEDIAWIKI_CREATION_STATUSES,
  mediawikiAccountCreationLocks,
  MediawikiCreationStatus,
} from "@/app/lib/database/schema";
import { db } from "@/app/lib/database/db";
import { and, eq, sql } from "drizzle-orm";
import { FlowResult, LeaseGuard } from "../classes-types";
import { decryptMwPassword } from "../pw-crypto";
import { verifyNewlyCreatedMediaWikiAccount } from "./account-verification";
import {
  fetchMediaWikiUserId,
  grantSysopGroupToColab,
  loginBureaucratSession,
} from "../mw-create-account-api";
import { persistAccountAndSyncRole } from "./account-persistence";
import { MW_API_URL, parseMediaWikiJsonResponse, USER_AGENT } from "../mw-http";
import { MW_REQUEST_TIMEOUT_MS, STALE_CREATING_MS } from "../times";
import {
  DistributedLockLostError,
  LockClock,
} from "../lock-lease/classes-types";
import { DbTransaction } from "./classes-types";

export async function runWithLease<T>(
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

export function parsePositiveBigIntToken(candidate: unknown): bigint | null {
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

export function normalizePositiveMwUserId(candidate: unknown): number | null {
  if (typeof candidate === "number") {
    return Number.isSafeInteger(candidate) && candidate > 0 ? candidate : null;
  }

  if (typeof candidate === "string") {
    const trimmed = candidate.trim();
    if (!/^\d+$/.test(trimmed)) {
      return null;
    }
    const parsed = Number(trimmed);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
  }

  return null;
}

export function extractPendingMwUserId(
  pendingAccount: Record<string, unknown>,
): number | null {
  const candidate = pendingAccount.mwUserId ?? pendingAccount.mw_user_id;
  return normalizePositiveMwUserId(candidate);
}

export function extractPendingFencingToken(
  pendingAccount: Record<string, unknown>,
): bigint | null {
  const candidate =
    pendingAccount.fencingToken ??
    pendingAccount.leaseFencingToken ??
    pendingAccount.lockFencingToken ??
    pendingAccount.lastFencingToken;

  return parsePositiveBigIntToken(candidate);
}

export function parseMediawikiCreationStatus(
  rawStatus: unknown,
): MediawikiCreationStatus | null {
  if (typeof rawStatus !== "string") {
    return null;
  }
  return (MEDIAWIKI_CREATION_STATUSES as readonly string[]).includes(rawStatus)
    ? (rawStatus as MediawikiCreationStatus)
    : null;
}

export function hasCompleteLocalCredentialsSnapshot(
  pendingAccount: unknown,
): boolean {
  if (!pendingAccount || typeof pendingAccount !== "object") {
    return false;
  }
  const record = pendingAccount as {
    mwUsername?: unknown;
    mwPasswordEncrypted?: unknown;
  };
  const hasUsername =
    typeof record.mwUsername === "string" &&
    record.mwUsername.trim().length > 0;
  const hasEncryptedPassword =
    typeof record.mwPasswordEncrypted === "string" &&
    record.mwPasswordEncrypted.trim().length > 0;

  return hasUsername && hasEncryptedPassword;
}

export function hasExpiredSnapshotAge(
  pendingAccount: Record<string, unknown>,
): boolean {
  const rawDate = pendingAccount.updatedAt ?? pendingAccount.createdAt;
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

export async function isCreatingStaleWithLease(
  userId: string,
  pendingAccount: Record<string, unknown>,
  lease: LeaseGuard,
): Promise<boolean> {
  lease.throwIfLostLocally();

  const pendingToken = extractPendingFencingToken(pendingAccount);

  return db.transaction(async (tx) => {
    lease.throwIfLostLocally();

    const activeLockRows = await tx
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

    const dbLockToken = parsePositiveBigIntToken(
      activeLockRows[0]?.fencingToken,
    );

    // Registro legado sem fencingToken: exige que o lock ativo pertença
    // à execução atual e que o snapshot tenha atingido a idade mínima.
    if (pendingToken === null) {
      return (
        dbLockToken === lease.fencingToken &&
        hasExpiredSnapshotAge(pendingAccount)
      );
    }

    // Se houver lock ativo correspondente ao mesmo token, a operação ainda está em andamento
    // mesmo que a chamada externa tenha ultrapassado STALE_CREATING_MS.
    if (dbLockToken !== null && dbLockToken === pendingToken) {
      return false;
    }

    // A execução atual possui um token mais recente que o registrado
    // na pendência e é a detentora do lock ativo no banco.
    if (lease.fencingToken > pendingToken) {
      return dbLockToken === lease.fencingToken;
    }

    // Se existe qualquer lock ativo com token diferente do pendente,
    // não podemos declarar a execução obsoleta apenas pela idade.
    // É necessário aguardar a resolução desse lock.
    if (dbLockToken !== null) {
      return false;
    }

    // Não existe lock ativo. A recuperação depende da idade do registro.
    return hasExpiredSnapshotAge(pendingAccount);
  });
}

export async function recoverAlreadyCreatedPendingAccount(
  userId: string,
  pendingAccount: {
    mwUsername: string;
    mwPasswordEncrypted: string;
  } & Record<string, unknown>,
  lease: LeaseGuard,
): Promise<FlowResult> {
  await runWithLease(lease, async () => undefined, { confirmDbBefore: true });

  const normalizedUsername = pendingAccount.mwUsername.trim();
  if (!normalizedUsername) {
    return {
      status: 400,
      body: {
        ok: false,
        error: "Nome de usuário MediaWiki pendente inválido para recuperação.",
        authenticated: false,
      },
    };
  }

  console.info(
    "[MediaWiki] Conta pendente já criada encontrada. Iniciando recuperação:",
    {
      userId,
      mwUsername: normalizedUsername,
      fencingToken: lease.fencingToken.toString(),
    },
  );

  let decryptedPassword = "";

  try {
    try {
      decryptedPassword = decryptMwPassword(pendingAccount.mwPasswordEncrypted);
    } catch (err) {
      console.error(
        "[MediaWiki] Falha ao descriptografar senha pendente no recovery:",
        err,
      );

      return {
        status: 500,
        body: {
          ok: false,
          error:
            "Não foi possível recuperar a credencial pendente da conta MediaWiki.",
          authenticated: false,
        },
      };
    }

    const verification = await runWithLease(
      lease,
      () =>
        verifyNewlyCreatedMediaWikiAccount(
          normalizedUsername,
          decryptedPassword,
          lease.signal,
        ),
      { confirmDbAfter: true },
    );

    if (verification.ok === false) {
      return {
        status: verification.status,
        body: {
          ok: false,
          error: verification.error,
          authenticated: false,
        },
      };
    }

    const pendingMwUserId = extractPendingMwUserId(pendingAccount);
    const fetchedMwUserId = await fetchMediaWikiUserIdBestEffort(
      normalizedUsername,
      lease,
      `recoverAlreadyCreatedPendingAccount:${userId}`,
    );

    if (
      pendingMwUserId !== null &&
      fetchedMwUserId !== null &&
      pendingMwUserId !== fetchedMwUserId
    ) {
      console.error(
        "[MediaWiki] Divergência crítica entre mwUserId pendente e retornado pelo MediaWiki. Abortando recuperação:",
        {
          userId,
          mwUsername: normalizedUsername,
          pendingMwUserId,
          fetchedMwUserId,
        },
      );

      return {
        status: 409,
        body: {
          ok: false,
          error:
            "A identidade da conta no MediaWiki diverge do registro pendente. A concessão de permissões foi bloqueada.",
          authenticated: false,
        },
      };
    }

    const mwUserId: number | null = fetchedMwUserId ?? pendingMwUserId;

    const bureaucratCookieJar = new Map<string, string>();
    const bureaucratLogin = await runWithLease(
      lease,
      () => loginBureaucratSession(bureaucratCookieJar, lease.signal),
      { confirmDbBefore: true, confirmDbAfter: true },
    );

    if (bureaucratLogin.ok === false) {
      return {
        status: bureaucratLogin.status,
        body: {
          ok: false,
          error: bureaucratLogin.error,
          authenticated: false,
          ...(bureaucratLogin.details !== undefined
            ? { details: bureaucratLogin.details }
            : {}),
        },
      };
    }

    const initialGroupsCheck = await runWithLease(
      lease,
      () => hasSysopGroupInMediaWiki(normalizedUsername, lease.signal),
      { confirmDbBefore: true, confirmDbAfter: true },
    );

    if (initialGroupsCheck.ok === false) {
      return {
        status: 502,
        body: {
          ok: false,
          error: initialGroupsCheck.error,
          authenticated: false,
        },
      };
    }

    if (!initialGroupsCheck.hasSysop) {
      const sysopGrant = await runWithLease(
        lease,
        () =>
          grantSysopGroupToColab(
            normalizedUsername,
            bureaucratCookieJar,
            lease.signal,
          ),
        { confirmDbBefore: true, confirmDbAfter: true },
      );

      if (sysopGrant.ok === false) {
        return {
          status: 502,
          body: {
            ok: false,
            error: sysopGrant.error,
            authenticated: false,
            ...(sysopGrant.details !== undefined
              ? { details: sysopGrant.details }
              : {}),
          },
        };
      }

      const confirmedGroupsCheck = await runWithLease(
        lease,
        () => hasSysopGroupInMediaWiki(normalizedUsername, lease.signal),
        { confirmDbBefore: true, confirmDbAfter: true },
      );

      if (confirmedGroupsCheck.ok === false || !confirmedGroupsCheck.hasSysop) {
        return {
          status: 502,
          body: {
            ok: false,
            error:
              confirmedGroupsCheck.ok === false
                ? confirmedGroupsCheck.error
                : "A permissão sysop não foi confirmada nos grupos da conta após a concessão.",
            authenticated: false,
          },
        };
      }
    }

    const persisted = await runWithLease(
      lease,
      () =>
        persistAccountAndSyncRole(
          {
            userId,
            mwUsername: normalizedUsername,
            plainPassword: decryptedPassword,
            mwUserId,
          },
          lease,
        ),
      { confirmDbBefore: true, confirmDbAfter: true },
    );

    if (persisted.ok === false) {
      return {
        status: persisted.status,
        body: {
          ok: false,
          error: persisted.error,
        },
      };
    }

    console.info(
      "[MediaWiki] Conta pendente recuperada, permissão sysop confirmada, persistida e pendência removida atomicamente.",
      { userId },
    );
    return {
      status: 201,
      body: {
        ok: true,
        alreadyExists: false,
        recovered: true,
        authenticated: true,
        username: normalizedUsername,
        mwUsername: normalizedUsername,
        ...(mwUserId !== null ? { mwUserId } : {}),
        role: persisted.role,
        message: "Conta pendente recuperada e vinculada com sucesso.",
      },
    };
  } finally {
    decryptedPassword = "";
  }
}

export async function fetchMediaWikiUserIdBestEffort(
  mwUsername: string,
  lease: LeaseGuard,
  context: string,
): Promise<number | null> {
  lease.throwIfLostLocally();

  try {
    const rawUserId = await runWithLease(
      lease,
      () => fetchMediaWikiUserId(mwUsername, lease.signal),
      { confirmDbAfter: true },
    );
    return normalizePositiveMwUserId(rawUserId);
  } catch (err) {
    if (err instanceof DistributedLockLostError || lease.signal.aborted) {
      throw new DistributedLockLostError();
    }

    console.warn(
      "[MediaWiki] Falha não bloqueante ao consultar mwUserId; prosseguindo sem mwUserId:",
      {
        context,
        mwUsername,
        fencingToken: lease.fencingToken.toString(),
        err,
      },
    );
    return null;
  }
}

export async function hasSysopGroupInMediaWiki(
  username: string,
  leaseSignal: AbortSignal,
): Promise<{ ok: true; hasSysop: boolean } | { ok: false; error: string }> {
  const url = new URL(MW_API_URL);
  url.searchParams.set("action", "query");
  url.searchParams.set("list", "users");
  url.searchParams.set("ususers", username);
  url.searchParams.set("usprop", "groups");
  url.searchParams.set("format", "json");
  url.searchParams.set("formatversion", "2");

  const res = await fetch(url.toString(), {
    method: "GET",
    headers: { "User-Agent": USER_AGENT },
    cache: "no-store",
    signal: createRequestSignal(leaseSignal),
  });

  if (!res.ok) {
    return {
      ok: false,
      error: `Falha ao consultar grupos do usuário no MediaWiki (HTTP ${res.status}).`,
    };
  }

  const parsed = await parseMediaWikiJsonResponse(
    res,
    "consultar grupos do usuário no MediaWiki",
  );
  if (!parsed.ok) {
    return { ok: false, error: parsed.error };
  }

  const data = parsed.data as {
    query?: {
      users?: Array<{
        missing?: boolean;
        groups?: string[];
      }>;
    };
  };

  const mwUser = data?.query?.users?.[0];
  if (!mwUser || mwUser.missing) {
    return {
      ok: false,
      error: `Usuário "${username}" não encontrado ao verificar grupos no MediaWiki.`,
    };
  }

  const groups = Array.isArray(mwUser.groups) ? mwUser.groups : [];
  return { ok: true, hasSysop: groups.includes("sysop") };
}

export function createRequestSignal(leaseSignal: AbortSignal): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(MW_REQUEST_TIMEOUT_MS);
  if (typeof AbortSignal.any === "function") {
    return AbortSignal.any([timeoutSignal, leaseSignal]);
  }

  const controller = new AbortController();

  const onAbort = (sourceSignal: AbortSignal) => {
    if (!controller.signal.aborted) {
      controller.abort(sourceSignal.reason ?? new DistributedLockLostError());
    }
    timeoutSignal.removeEventListener("abort", handleTimeoutAbort);
    leaseSignal.removeEventListener("abort", handleLeaseAbort);
  };

  const handleTimeoutAbort = () => onAbort(timeoutSignal);
  const handleLeaseAbort = () => onAbort(leaseSignal);

  if (timeoutSignal.aborted) {
    handleTimeoutAbort();
    return controller.signal;
  }

  if (leaseSignal.aborted) {
    handleLeaseAbort();
    return controller.signal;
  }

  timeoutSignal.addEventListener("abort", handleTimeoutAbort, { once: true });
  leaseSignal.addEventListener("abort", handleLeaseAbort, { once: true });

  return controller.signal;
}

export async function assertLeaseTokenActiveInTx(
  tx: DbTransaction,
  userId: string,
  lease: LeaseGuard,
  ownerToken?: string,
): Promise<void> {
  lease.throwIfLostLocally();

  const rows = await tx
    .select({
      ownerToken: mediawikiAccountCreationLocks.ownerToken,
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

  const activeLock = rows[0];
  if (!activeLock || BigInt(activeLock.fencingToken) !== lease.fencingToken) {
    throw new DistributedLockLostError();
  }

  if (ownerToken !== undefined && activeLock.ownerToken !== ownerToken) {
    throw new DistributedLockLostError();
  }
}

export async function releaseDistributedCreationLock(
  userId: string,
  ownerToken: string,
  fencingToken: bigint,
): Promise<void> {
  try {
    await db
      .delete(mediawikiAccountCreationLocks)
      .where(
        and(
          eq(mediawikiAccountCreationLocks.userId, userId),
          eq(mediawikiAccountCreationLocks.ownerToken, ownerToken),
          eq(mediawikiAccountCreationLocks.fencingToken, fencingToken),
        ),
      );
  } catch (err) {
    console.warn("[MediaWiki] Falha ao liberar lock distribuído:", {
      userId,
      fencingToken: fencingToken.toString(),
      err,
    });
  }
}

//Resultado confirmado com api/test-db-clock
export const postgresClock: LockClock = {
  async nowMs(): Promise<number> {
    const result = await db.execute(
      sql`SELECT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::bigint AS now_ms`,
    );

    const parsed = Number(result.rows[0]?.now_ms);

    if (!Number.isFinite(parsed)) {
      throw new Error("Horário inválido retornado pelo PostgreSQL.");
    }

    return parsed;
  },
};
