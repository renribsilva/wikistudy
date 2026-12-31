import { DistributedLockLostError } from "../../lock-lease/classes-types";
import {
  loginBureaucratSession,
  verifyMediaWikiCredentials,
} from "../../auth-account/mw-auth";
import { decryptMwPassword } from "../../auth-account/helpers/mw-pw-crypto";
import { FlowResult, LeaseGuard } from "../../classes-types";
import {
  MEDIAWIKI_CREATION_STATUSES,
  mediawikiAccountCreationLocks,
  MediawikiCreationStatus,
} from "@/app/lib/databases/wikistudy-database/schema";
import { db } from "@/app/lib/databases/wikistudy-database/db";
import { and, eq, sql } from "drizzle-orm";
import {
  PENDING_STALE_CHECK_OPERATION_TIMEOUT_MS,
  PENDING_STALE_CHECK_STATEMENT_TIMEOUT_MS,
  STALE_CREATING_MS,
} from "../../times";
import {
  grantSysopGroupToColab,
  hasSysopGroupInMediaWiki,
  lookupMediaWikiUser,
} from "../../auth-account/mw-bureau";
import {
  fetchMediaWikiUserIdBestEffort,
  postgresClock,
} from "../account-fetch";
import { persistAccountAndSyncRole } from "../account-persistence";
import { awaitWithAbortSignal } from "../../lock-lease/helpers/await-with-abort-signal";

const AUTO_GRANT_SYSOP = false;

export type VerifyAccountResult =
  | { ok: true }
  | {
      ok: false;
      status: number;
      error: string;
      failure:
        | "credential-decryption"
        | "timeout"
        | "transport"
        | "missing-token"
        | "http"
        | "rejected"
        | "username-mismatch";
    };

function parsePositiveBigIntToken(candidate: unknown): bigint | null {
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

function extractPendingFencingToken(
  pendingAccount: Record<string, unknown>,
): bigint | null {
  const candidate =
    pendingAccount.fencingToken ??
    pendingAccount.leaseFencingToken ??
    pendingAccount.lockFencingToken ??
    pendingAccount.lastFencingToken;

  return parsePositiveBigIntToken(candidate);
}

function hasExpiredSnapshotAge(
  pendingAccount: Record<string, unknown>,
  dbNowMs: number,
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

  return dbNowMs - timestamp >= STALE_CREATING_MS;
}

function extractPendingMwUserId(
  pendingAccount: Record<string, unknown>,
): number | null {
  const candidate = pendingAccount.mwUserId ?? pendingAccount.mw_user_id;
  return normalizePositiveMwUserId(candidate);
}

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

export async function isCreatingStaleWithLease(
  userId: string,
  pendingAccount: Record<string, unknown>,
  lease: LeaseGuard,
): Promise<boolean> {
  lease.throwIfLostLocally();

  const pendingToken = extractPendingFencingToken(pendingAccount);
  const timeoutSignal = AbortSignal.timeout(
    PENDING_STALE_CHECK_OPERATION_TIMEOUT_MS,
  );

  // Lido antes da transação para não pedir uma segunda conexão dentro dela.
  const dbNowMs = await postgresClock.nowMs();

  const txPromise = db.transaction(async (tx) => {
    lease.throwIfLostLocally();

    await tx.execute(
      sql`SELECT set_config(
        'statement_timeout',
        ${String(PENDING_STALE_CHECK_STATEMENT_TIMEOUT_MS)},
        true
      )`,
    );

    const activeLockRows = await tx
      .select({
        fencingToken: mediawikiAccountCreationLocks.fencingToken,
      })
      .from(mediawikiAccountCreationLocks)
      .where(
        and(
          eq(mediawikiAccountCreationLocks.userId, userId),
          sql`${mediawikiAccountCreationLocks.expiresAt} > clock_timestamp()`,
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
        hasExpiredSnapshotAge(pendingAccount, dbNowMs)
      );
    }

    // Se houver lock ativo correspondente ao mesmo token, a operação ainda
    // está em andamento mesmo que a chamada externa tenha ultrapassado
    // STALE_CREATING_MS.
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
    return hasExpiredSnapshotAge(pendingAccount, dbNowMs);
  });

  // Evita rejeição não tratada caso o timeout operacional ocorra primeiro.
  txPromise.catch(() => {});

  return awaitWithAbortSignal(txPromise, timeoutSignal);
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
        code: "INVALID_PENDING_USERNAME",
        error: "Nome de usuário MediaWiki pendente inválido para recuperação.",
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
          code: "PENDING_PASSWORD_DECRYPT_FAILED",
          error:
            "Não foi possível recuperar a credencial pendente da conta MediaWiki.",
        },
      };
    }

    const verification = await runWithLease(
      lease,
      () =>
        verifyMediaWikiAccount(normalizedUsername, decryptedPassword, {
          signal: lease.signal,
        }),
      { confirmDbAfter: true },
    );

    if (verification.ok === false) {
      return {
        status: verification.status,
        body: {
          ok: false,
          code: "ACCOUNT_VERIFICATION_FAILED",
          error: verification.error,
        },
      };
    }

    const pendingMwUserId = extractPendingMwUserId(pendingAccount);
    let mwUserId: number | null = null;

    if (pendingMwUserId !== null) {
      const identityLookup = await runWithLease(
        lease,
        () => lookupMediaWikiUser(normalizedUsername, lease.signal),
        { confirmDbBefore: true, confirmDbAfter: true },
      );

      if (identityLookup.status === "inconclusive") {
        console.warn(
          "[MediaWiki] Consulta de identidade inconclusiva no recovery; abortando recuperação:",
          {
            userId,
            mwUsername: normalizedUsername,
            pendingMwUserId,
            reason: identityLookup.error,
            fencingToken: lease.fencingToken.toString(),
          },
        );

        return {
          status: 502,
          body: {
            ok: false,
            code: "ACCOUNT_USER_ID_LOOKUP_FAILED",
            error:
              "Não foi possível confirmar a identidade da conta no MediaWiki para concluir a recuperação.",
          },
        };
      }

      if (identityLookup.status !== "found" || identityLookup.userId === null) {
        console.warn(
          "[MediaWiki] Identidade da conta não confirmada via lookup no recovery; abortando recuperação:",
          {
            userId,
            mwUsername: normalizedUsername,
            pendingMwUserId,
            lookupStatus: identityLookup.status,
            fetchedMwUserId:
              identityLookup.status === "found" ? identityLookup.userId : null,
            fencingToken: lease.fencingToken.toString(),
          },
        );

        return {
          status: 502,
          body: {
            ok: false,
            code: "ACCOUNT_USER_ID_NOT_FOUND",
            error:
              "Não foi possível confirmar o identificador da conta no MediaWiki para validar o registro pendente.",
          },
        };
      }

      if (identityLookup.userId !== pendingMwUserId) {
        console.error(
          "[MediaWiki] Divergência crítica entre mwUserId pendente e retornado pelo MediaWiki. Abortando recuperação:",
          {
            userId,
            mwUsername: normalizedUsername,
            pendingMwUserId,
            fetchedMwUserId: identityLookup.userId,
          },
        );

        return {
          status: 409,
          body: {
            ok: false,
            code: "ACCOUNT_USER_ID_MISMATCH",
            error:
              "A identidade da conta no MediaWiki diverge do registro pendente. A concessão de permissões foi bloqueada.",
          },
        };
      }

      mwUserId = identityLookup.userId;
    } else {
      mwUserId = await fetchMediaWikiUserIdBestEffort(
        normalizedUsername,
        lease,
        `recoverAlreadyCreatedPendingAccount:${userId}`,
      );
    }

    if (AUTO_GRANT_SYSOP) {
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
            code: "BUREAUCRAT_LOGIN_FAILED",
            error: bureaucratLogin.error,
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
            code: "SYSOP_GROUP_CHECK_FAILED",
            error: initialGroupsCheck.error,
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
              code: "SYSOP_GROUP_GRANT_FAILED",
              error: sysopGrant.error,
            },
          };
        }

        const confirmedGroupsCheck = await runWithLease(
          lease,
          () => hasSysopGroupInMediaWiki(normalizedUsername, lease.signal),
          { confirmDbBefore: true, confirmDbAfter: true },
        );

        if (
          confirmedGroupsCheck.ok === false ||
          !confirmedGroupsCheck.hasSysop
        ) {
          return {
            status: 502,
            body: {
              ok: false,
              code: "SYSOP_GROUP_CONFIRMATION_FAILED",
              error:
                confirmedGroupsCheck.ok === false
                  ? confirmedGroupsCheck.error
                  : "A permissão sysop não foi confirmada nos grupos da conta após a concessão.",
            },
          };
        }
      }
    }

    // Não envolver em runWithLease: a persistência já valida o lease dentro
    // da transação. Uma verificação posterior ao commit poderia retornar
    // erro de lock perdido mesmo que a conta já tenha sido persistida
    // com sucesso.
    const persisted = await persistAccountAndSyncRole(
      {
        userId,
        mwUsername: normalizedUsername,
        plainPassword: decryptedPassword,
        mwUserId,
      },
      lease,
    );

    if (persisted.ok === false) {
      return {
        status: persisted.status,
        body: {
          ok: false,
          code: "ACCOUNT_PERSIST_FAILED",
          error: persisted.error,
        },
      };
    }

    console.info(
      "[MediaWiki] Conta pendente recuperada, persistida e pendência removida atomicamente.",
      { userId },
    );
    return {
      status: 201,
      body: {
        ok: true,
        code: "ACCOUNT_RECOVERED",
        alreadyExists: false,
        recovered: true,
        authenticated: true,
        username: normalizedUsername,
        ...(mwUserId !== null ? { mwUserId } : {}),
        role: persisted.role,
        message: "Conta pendente recuperada e vinculada com sucesso.",
      },
    };
  } finally {
    decryptedPassword = "";
  }
}

export async function verifyMediaWikiAccount(
  mwUsername: string,
  password: string,
  options: {
    encrypted?: boolean;
    signal?: AbortSignal;
    failureMessage?: string;
  } = {},
): Promise<VerifyAccountResult> {
  const { encrypted = false, signal, failureMessage } = options;

  if (signal?.aborted) {
    throw new DistributedLockLostError();
  }

  let decryptedPassword: string | undefined;

  try {
    const plainPassword = encrypted
      ? (decryptedPassword = decryptMwPassword(password))
      : password;

    const authentication = await verifyMediaWikiCredentials(
      mwUsername,
      plainPassword,
      signal,
    );

    if (signal?.aborted) {
      throw new DistributedLockLostError();
    }

    if (authentication.ok === false) {
      return {
        ok: false,
        status: authentication.status,
        error: failureMessage ?? authentication.error,
        failure: authentication.failure,
      };
    }

    return { ok: true };
  } catch (err) {
    if (err instanceof DistributedLockLostError || signal?.aborted) {
      throw new DistributedLockLostError();
    }

    if (encrypted && decryptedPassword === undefined) {
      return {
        ok: false,
        status: 500,
        error:
          "Não foi possível recuperar a credencial da conta MediaWiki. Verifique a chave de criptografia.",
        failure: "credential-decryption",
      };
    }

    throw err;
  } finally {
    if (decryptedPassword !== undefined) {
      decryptedPassword = "";
    }
  }
}
