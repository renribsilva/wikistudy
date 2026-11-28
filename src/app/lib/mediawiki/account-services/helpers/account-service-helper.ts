import {
  MEDIAWIKI_CREATION_STATUSES,
  mediawikiAccountCreationLocks,
  MediawikiCreationStatus,
} from "@/app/lib/database/schema";
import { DistributedLockLostError, LeaseGuard } from "../../lock-lease";
import { db } from "@/app/lib/database/db";
import { and, eq, sql } from "drizzle-orm";
import type { FlowResult } from "../account-service";
import { decryptMwPassword } from "../../pw-crypto";
import { verifyNewlyCreatedMediaWikiAccount } from "../account-verification";
import { fetchMediaWikiUserId } from "../../mw-create-account-api";
import { persistAccountAndSyncRole } from "../account-persistence";

const STALE_CREATING_MS = 2 * 60 * 1000;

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

  console.info(
    "[MediaWiki] Conta pendente já criada encontrada. Iniciando recuperação:",
    {
      userId,
      mwUsername: pendingAccount.mwUsername,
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
          pendingAccount.mwUsername,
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
      pendingAccount.mwUsername,
      lease,
      `recoverAlreadyCreatedPendingAccount:${userId}`,
    );

    let mwUserId: number | null = null;
    if (fetchedMwUserId !== null) {
      if (pendingMwUserId !== null && pendingMwUserId !== fetchedMwUserId) {
        console.warn(
          "[MediaWiki] Divergência entre mwUserId pendente e retornado pelo MediaWiki. Usando ID do MediaWiki:",
          {
            userId,
            mwUsername: pendingAccount.mwUsername,
            pendingMwUserId,
            fetchedMwUserId,
          },
        );
      }
      mwUserId = fetchedMwUserId;
    } else if (pendingMwUserId !== null) {
      console.warn(
        "[MediaWiki] Não foi possível confirmar mwUserId pendente no MediaWiki; omitindo mwUserId não verificado:",
        {
          userId,
          mwUsername: pendingAccount.mwUsername,
          pendingMwUserId,
        },
      );
    }

    const persisted = await runWithLease(
      lease,
      () =>
        persistAccountAndSyncRole(
          {
            userId,
            mwUsername: pendingAccount.mwUsername,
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
      "[MediaWiki] Conta pendente recuperada, persistida e pendência removida atomicamente.",
      { userId },
    );
    return {
      status: 201,
      body: {
        ok: true,
        alreadyExists: false,
        recovered: true,
        authenticated: true,
        username: pendingAccount.mwUsername,
        mwUsername: pendingAccount.mwUsername,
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
