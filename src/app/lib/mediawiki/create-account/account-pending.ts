import "server-only";

import { and, eq, isNull, lte, or, sql } from "drizzle-orm";
import { db } from "@/app/lib/databases/wikistudy-database/db";
import {
  type MediawikiCreationStatus,
  mediawikiAccountPending,
} from "@/app/lib/databases/wikistudy-database/schema";
import {
  decryptMwPassword,
  encryptMwPassword,
} from "@/app/lib/mediawiki/auth-account/helpers/mw-pw-crypto";
import {
  generateMwPassword,
  toValidMwUsername,
} from "@/app/lib/mediawiki/auth-account/helpers/mw-credentials";
import { LeaseGuard } from "../classes-types";
import { DistributedLockLostError } from "../lock-lease/classes-types";
import { DbTransaction } from "./classes-types";
import { assertLeaseTokenActiveInTx } from "./account-fetch";

export type PendingMediaWikiAccount = Awaited<
  ReturnType<typeof findPendingAccountByUserId>
>;

export type PreparedMwAccount =
  | { ok: true; username: string; password: string }
  | { ok: false; status: number; error: string };

export type PendingPatch = {
  status?: MediawikiCreationStatus;
  mwUsername?: string;
};

export type UpdatePendingResult =
  { ok: true; updated: boolean } | { ok: false; error: string };

export class PendingStatusPersistenceError extends Error {
  constructor(
    message = "Falha ao persistir estado pendente da conta MediaWiki no banco de dados.",
  ) {
    super(message);
    this.name = "PendingStatusPersistenceError";
  }
}

function toBigIntOrNull(candidate: unknown): bigint | null {
  if (candidate === null || candidate === undefined) {
    return null;
  }
  if (typeof candidate === "bigint") {
    return candidate > BigInt(0) ? candidate : null;
  }
  if (typeof candidate === "number" && Number.isSafeInteger(candidate)) {
    return BigInt(candidate);
  }
  if (typeof candidate === "string") {
    const trimmed = candidate.trim();
    if (!/^\d+$/.test(trimmed)) {
      return null;
    }
    try {
      return BigInt(trimmed);
    } catch {
      return null;
    }
  }
  return null;
}

export async function findPendingAccountByUserId(userId: string) {
  const [pending] = await db
    .select()
    .from(mediawikiAccountPending)
    .where(eq(mediawikiAccountPending.userId, userId))
    .limit(1);

  return pending;
}

export async function insertPendingAccountIfAbsent(
  userId: string,
  mwUsername: string,
  mwPasswordEncrypted: string,
  fencingToken?: bigint,
  executor: DbTransaction | typeof db = db,
): Promise<void> {
  await executor
    .insert(mediawikiAccountPending)
    .values({
      userId,
      mwUsername,
      mwPasswordEncrypted,
      status: "PREPARED",
      ...(fencingToken !== undefined ? { lastFencingToken: fencingToken } : {}),
    })
    .onConflictDoNothing({
      target: mediawikiAccountPending.userId,
    });
}

async function runUpdatePendingInTx(
  tx: DbTransaction,
  userId: string,
  lease: LeaseGuard,
  patch: PendingPatch,
): Promise<UpdatePendingResult> {
  await assertLeaseTokenActiveInTx(tx, userId, lease);

  const updated = await tx
    .update(mediawikiAccountPending)
    .set({
      ...patch,
      lastFencingToken: lease.fencingToken,
      updatedAt: sql`now()`,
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

  return { ok: true, updated: updated.length > 0 };
}

export async function updatePendingAccountWithFence(
  userId: string,
  lease: LeaseGuard,
  patch: PendingPatch,
  executor: DbTransaction | typeof db = db,
): Promise<UpdatePendingResult> {
  try {
    if ("transaction" in executor) {
      return await executor.transaction((tx) =>
        runUpdatePendingInTx(tx, userId, lease, patch),
      );
    }
    return await runUpdatePendingInTx(executor, userId, lease, patch);
  } catch (err) {
    if (err instanceof DistributedLockLostError) {
      throw err;
    }

    const message = err instanceof Error ? err.message : String(err);
    console.error("[MediaWiki] Falha ao atualizar registro pendente:", {
      userId,
      patch,
      fencingToken: lease.fencingToken.toString(),
      err,
    });
    return { ok: false, error: message };
  }
}

export async function setPendingStatus(
  userId: string,
  status: MediawikiCreationStatus,
  lease: LeaseGuard,
  executor: DbTransaction | typeof db = db,
): Promise<UpdatePendingResult> {
  return await updatePendingAccountWithFence(
    userId,
    lease,
    { status },
    executor,
  );
}

export async function persistPendingStatusOrThrow(
  userId: string,
  status: MediawikiCreationStatus,
  lease: LeaseGuard,
): Promise<void> {
  lease.throwIfLostLocally();

  const res: UpdatePendingResult = await setPendingStatus(
    userId,
    status,
    lease,
  );

  if (res.ok === false) {
    throw new PendingStatusPersistenceError(
      `Falha ao persistir status ${status} para userId=${userId}: ${res.error}`,
    );
  }

  if (!res.updated) {
    await lease.assertActiveInDb();

    throw new PendingStatusPersistenceError(
      `Nenhum registro pendente foi atualizado para o status ${status} (userId=${userId}).`,
    );
  }
}

export async function recordPendingStatusBestEffort(
  userId: string,
  status: MediawikiCreationStatus,
  lease: LeaseGuard,
  context: string,
): Promise<void> {
  try {
    const res: UpdatePendingResult = await setPendingStatus(
      userId,
      status,
      lease,
    );
    if (res.ok === false) {
      console.error(
        "[MediaWiki] Falha de persistência ao registrar estado pendente após erro:",
        {
          userId,
          status,
          fencingToken: lease.fencingToken.toString(),
          context,
          dbError: res.error,
        },
      );
      return;
    }

    if (!res.updated) {
      console.warn(
        "[MediaWiki] Atualização best-effort de estado pendente não aplicada (registro ausente ou fencing token superado):",
        {
          userId,
          status,
          fencingToken: lease.fencingToken.toString(),
          context,
        },
      );
    }
  } catch (err) {
    if (err instanceof DistributedLockLostError) {
      console.warn(
        "[MediaWiki] Ignorando atualização best-effort de pendência: lease inativo ou superado:",
        {
          userId,
          status,
          fencingToken: lease.fencingToken.toString(),
          context,
        },
      );
      return;
    }
    throw err;
  }
}

export async function updatePendingAccountUsernameInDb(
  userId: string,
  mwUsername: string,
  lease: LeaseGuard,
): Promise<void> {
  lease.throwIfLostLocally();

  const res = await updatePendingAccountWithFence(userId, lease, {
    mwUsername,
  });

  if (res.ok === false) {
    console.error(
      "[MediaWiki] Falha ao sincronizar username canônico/normalizado no banco:",
      {
        userId,
        mwUsername,
        fencingToken: lease.fencingToken.toString(),
        dbError: res.error,
      },
    );
    await lease.assertActiveInDb();
    throw new PendingStatusPersistenceError(
      `Falha ao sincronizar username canônico "${mwUsername}" para userId=${userId}: ${res.error}`,
    );
  }

  if (!res.updated) {
    await lease.assertActiveInDb();
    throw new PendingStatusPersistenceError(
      `Nenhum registro pendente encontrado ou elegível para sincronizar o username "${mwUsername}" (userId=${userId}).`,
    );
  }
}

export async function preparePendingMediaWikiAccount(
  userId: string,
  lease: LeaseGuard,
): Promise<PreparedMwAccount> {
  lease.throwIfLostLocally();
  await lease.assertActiveInDb();

  const fencingToken = lease.fencingToken;

  let existingPending: PendingMediaWikiAccount;
  try {
    existingPending = await findPendingAccountByUserId(userId);
    await lease.assertActiveInDb();
  } catch (err) {
    if (err instanceof DistributedLockLostError) {
      throw err;
    }
    console.error(
      "[MediaWiki] Falha ao consultar credencial pendente no banco:",
      err,
    );
    return {
      ok: false,
      status: 500,
      error: "Falha ao preparar credenciais da conta MediaWiki.",
    };
  }

  if (existingPending) {
    const existingToken = toBigIntOrNull(existingPending.lastFencingToken);
    if (existingToken !== null && existingToken > fencingToken) {
      await lease.assertActiveInDb();
      return {
        ok: false,
        status: 409,
        error: "Registro pendente já gerenciado por execução mais recente.",
      };
    }

    try {
      const password = decryptMwPassword(existingPending.mwPasswordEncrypted);
      const fenceRes = await updatePendingAccountWithFence(userId, lease, {});
      if (fenceRes.ok === false) {
        return {
          ok: false,
          status: 500,
          error: "Falha ao preparar credenciais da conta MediaWiki.",
        };
      }
      if (!fenceRes.updated) {
        return {
          ok: false,
          status: 409,
          error: "Registro pendente já gerenciado por execução mais recente.",
        };
      }
      await lease.assertActiveInDb();
      return {
        ok: true,
        username: existingPending.mwUsername,
        password,
      };
    } catch (err) {
      if (err instanceof DistributedLockLostError) {
        throw err;
      }
      console.error(
        "[MediaWiki] Falha ao descriptografar credencial pendente:",
        err,
      );
      return {
        ok: false,
        status: 500,
        error: "Falha ao preparar credenciais da conta MediaWiki.",
      };
    }
  }

  const candidateUsername = toValidMwUsername(userId);
  const candidatePassword = generateMwPassword();
  const candidateEncrypted = encryptMwPassword(candidatePassword);

  try {
    const fenceRes = await db.transaction(async (tx) => {
      await assertLeaseTokenActiveInTx(tx, userId, lease);
      await insertPendingAccountIfAbsent(
        userId,
        candidateUsername,
        candidateEncrypted,
        lease.fencingToken,
        tx,
      );
      return await runUpdatePendingInTx(tx, userId, lease, {});
    });

    if (fenceRes.ok === false) {
      return {
        ok: false,
        status: 500,
        error: "Falha ao preparar credenciais da conta MediaWiki.",
      };
    }
    if (!fenceRes.updated) {
      return {
        ok: false,
        status: 409,
        error: "Registro pendente já gerenciado por execução mais recente.",
      };
    }
  } catch (err) {
    if (err instanceof DistributedLockLostError) {
      throw err;
    }
    console.error(
      "[MediaWiki] Falha ao persistir credencial pendente no banco:",
      err,
    );
    return {
      ok: false,
      status: 500,
      error: "Falha ao preparar credenciais da conta MediaWiki.",
    };
  }

  let persistedPending: PendingMediaWikiAccount;
  try {
    persistedPending = await findPendingAccountByUserId(userId);
    await lease.assertActiveInDb();
  } catch (err) {
    if (err instanceof DistributedLockLostError) {
      throw err;
    }
    console.error(
      "[MediaWiki] Falha ao recuperar credencial pendente após inserção:",
      err,
    );
    return {
      ok: false,
      status: 500,
      error: "Falha ao preparar credenciais da conta MediaWiki.",
    };
  }

  if (!persistedPending) {
    return {
      ok: false,
      status: 500,
      error: "Falha ao preparar credenciais da conta MediaWiki.",
    };
  }

  const persistedToken = toBigIntOrNull(persistedPending.lastFencingToken);
  if (persistedToken !== null && persistedToken > fencingToken) {
    return {
      ok: false,
      status: 409,
      error: "Registro pendente já gerenciado por execução mais recente.",
    };
  }

  try {
    const password = decryptMwPassword(persistedPending.mwPasswordEncrypted);
    return {
      ok: true,
      username: persistedPending.mwUsername,
      password,
    };
  } catch (err) {
    console.error(
      "[MediaWiki] Falha ao descriptografar credencial persistida:",
      err,
    );
    return {
      ok: false,
      status: 500,
      error: "Falha ao preparar credenciais da conta MediaWiki.",
    };
  }
}

export async function resolveValidatedPreparedAccount(
  userId: string,
  lease: LeaseGuard,
  preparedAccount?: PreparedMwAccount,
): Promise<PreparedMwAccount> {
  lease.throwIfLostLocally();
  await lease.assertActiveInDb();

  if (!preparedAccount) {
    const prepared = await preparePendingMediaWikiAccount(userId, lease);
    await lease.assertActiveInDb();
    return prepared;
  }

  if (preparedAccount.ok === false) {
    await lease.assertActiveInDb();
    return preparedAccount;
  }

  try {
    const pending = await findPendingAccountByUserId(userId);
    await lease.assertActiveInDb();

    if (!pending) {
      console.warn(
        "[MediaWiki] preparedAccount sem registro persistido para userId; preparando via banco:",
        { userId, fencingToken: lease.fencingToken.toString() },
      );
      const prepared = await preparePendingMediaWikiAccount(userId, lease);
      await lease.assertActiveInDb();
      return prepared;
    }

    const pendingToken = toBigIntOrNull(pending.lastFencingToken);
    if (pendingToken !== null && pendingToken > lease.fencingToken) {
      console.warn(
        "[MediaWiki] preparedAccount pertence a registro pendente superado por fencing token maior:",
        {
          userId,
          currentFencingToken: lease.fencingToken.toString(),
          persistedFencingToken: pendingToken.toString(),
        },
      );
      await lease.assertActiveInDb();
      throw new DistributedLockLostError();
    }

    const persistedPassword = decryptMwPassword(pending.mwPasswordEncrypted);
    await lease.assertActiveInDb();

    const fenceUpdate = await updatePendingAccountWithFence(userId, lease, {});
    if (fenceUpdate.ok === false) {
      throw new PendingStatusPersistenceError(
        `Falha ao atualizar fencing token da pendência: ${fenceUpdate.error}`,
      );
    }

    if (!fenceUpdate.updated) {
      await lease.assertActiveInDb();
      throw new DistributedLockLostError();
    }

    await lease.assertActiveInDb();

    if (
      pending.mwUsername !== preparedAccount.username ||
      persistedPassword !== preparedAccount.password
    ) {
      console.warn(
        "[MediaWiki] preparedAccount não corresponde à credencial persistida do userId; usando credencial persistida:",
        { userId, fencingToken: lease.fencingToken.toString() },
      );
      return {
        ok: true,
        username: pending.mwUsername,
        password: persistedPassword,
      };
    }

    return preparedAccount;
  } catch (err) {
    if (
      err instanceof DistributedLockLostError ||
      err instanceof PendingStatusPersistenceError
    ) {
      throw err;
    }
    await lease.assertActiveInDb();
    console.error(
      "[MediaWiki] Falha ao validar preparedAccount contra o banco; tentando preparar novamente:",
      { userId, fencingToken: lease.fencingToken.toString(), err },
    );
    const prepared = await preparePendingMediaWikiAccount(userId, lease);
    await lease.assertActiveInDb();
    return prepared;
  }
}
