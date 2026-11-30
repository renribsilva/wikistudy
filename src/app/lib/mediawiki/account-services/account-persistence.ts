import "server-only";

import { and, eq, isNull, lte, ne, or, sql } from "drizzle-orm";
import { db } from "@/app/lib/database/db";
import {
  mediawikiAccountCreationLocks,
  mediawikiAccountPending,
  mediawikiAccounts,
  type UserRole,
  users,
} from "@/app/lib/database/schema";
import { encryptMwPassword } from "@/app/lib/mediawiki/pw-crypto";
import { updateSession } from "../../session/session-cryto";
import { LeaseGuard } from "../classes-types";
import { DistributedLockLostError } from "../lock-lease/classes-types";
import { DbTransaction } from "./classes-types";
import { assertLeaseTokenActiveInTx } from "./helpers";

export type PersistAccountResult =
  | { ok: true; role: UserRole }
  | { ok: false; status: number; error: string };

function normalizeMwUserIdToBigInt(
  rawUserId: number | bigint | null | undefined,
): bigint | null {
  if (typeof rawUserId === "bigint") {
    return rawUserId > BigInt(0) ? rawUserId : null;
  }

  if (typeof rawUserId === "number") {
    return Number.isSafeInteger(rawUserId) && rawUserId > 0
      ? BigInt(rawUserId)
      : null;
  }

  return null;
}

async function deletePendingAccountInsideTx(
  tx: DbTransaction,
  userId: string,
  lease: LeaseGuard,
): Promise<void> {
  await assertLeaseTokenActiveInTx(tx, userId, lease);

  const [activeLock] = await tx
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

  if (!activeLock || BigInt(activeLock.fencingToken) !== lease.fencingToken) {
    throw new DistributedLockLostError();
  }

  // Garante que nunca apagaremos uma pendência criada/assumida por um fencingToken mais recente
  const [newerPending] = await tx
    .select({
      lastFencingToken: mediawikiAccountPending.lastFencingToken,
    })
    .from(mediawikiAccountPending)
    .where(eq(mediawikiAccountPending.userId, userId))
    .for("update")
    .limit(1);

  if (
    newerPending?.lastFencingToken !== null &&
    newerPending?.lastFencingToken !== undefined &&
    BigInt(newerPending.lastFencingToken) > lease.fencingToken
  ) {
    throw new DistributedLockLostError();
  }

  await tx
    .delete(mediawikiAccountPending)
    .where(
      and(
        eq(mediawikiAccountPending.userId, userId),
        or(
          isNull(mediawikiAccountPending.lastFencingToken),
          lte(mediawikiAccountPending.lastFencingToken, lease.fencingToken),
        ),
      ),
    );
}

export async function clearPendingMediaWikiAccount(
  userId: string,
  lease: LeaseGuard,
): Promise<void> {
  lease.throwIfLostLocally();

  await db.transaction(async (tx) => {
    await deletePendingAccountInsideTx(tx, userId, lease);
  });
}

export async function persistAccountAndSyncRole(
  params: {
    userId: string;
    mwUsername: string;
    plainPassword?: string;
    mwUserId?: number | bigint | null;
  },
  lease: LeaseGuard,
): Promise<PersistAccountResult> {
  const { userId, mwUsername, plainPassword, mwUserId } = params;

  lease.throwIfLostLocally();

  const shouldPersistNewAccount = typeof plainPassword === "string";
  const mwPasswordEncrypted = shouldPersistNewAccount
    ? encryptMwPassword(plainPassword)
    : undefined;
  const mwUserIdBigInt = normalizeMwUserIdToBigInt(mwUserId);
  const mwUserIdUpdateExpr =
    mwUserIdBigInt !== null
      ? sql`COALESCE(${mwUserIdBigInt}::bigint, ${mediawikiAccounts.mwUserId})`
      : mediawikiAccounts.mwUserId;

  const effectiveRole = await db.transaction(async (tx) => {
    await assertLeaseTokenActiveInTx(tx, userId, lease);

    if (shouldPersistNewAccount && mwPasswordEncrypted) {
      const upserted = await tx
        .insert(mediawikiAccounts)
        .values({
          userId,
          mwUsername,
          mwUserId: mwUserIdBigInt,
          mwPasswordEncrypted,
          lastFencingToken: lease.fencingToken,
        })
        .onConflictDoUpdate({
          target: mediawikiAccounts.userId,
          set: {
            mwUsername,
            mwPasswordEncrypted,
            lastFencingToken: lease.fencingToken,
            mwUserId: mwUserIdUpdateExpr,
          },
          setWhere: or(
            isNull(mediawikiAccounts.lastFencingToken),
            lte(mediawikiAccounts.lastFencingToken, lease.fencingToken),
          ),
        })
        .returning({ userId: mediawikiAccounts.userId });

      if (upserted.length === 0) {
        throw new DistributedLockLostError();
      }
    }

    const [updatedUser] = await tx
      .update(users)
      .set({ role: "colab" })
      .where(and(eq(users.id, userId), ne(users.role, "admin")))
      .returning({ role: users.role });

    let role: UserRole;

    if (updatedUser) {
      role = updatedUser.role;
    } else {
      const [currentUser] = await tx
        .select({ role: users.role })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

      if (!currentUser) {
        throw new Error(
          "Usuário não encontrado após criação da conta MediaWiki.",
        );
      }

      role = currentUser.role;
    }

    if (shouldPersistNewAccount) {
      await deletePendingAccountInsideTx(tx, userId, lease);
    }

    await assertLeaseTokenActiveInTx(tx, userId, lease);

    return role;
  });

  lease.throwIfLostLocally();
  await lease.assertActiveInDb();

  try {
    await updateSession(effectiveRole);
  } catch (err) {
    console.warn(
      "[MediaWiki] Conta persistida e role sincronizada no banco, mas falha ao atualizar cookie de sessão:",
      { userId, effectiveRole, err },
    );
  }

  return { ok: true, role: effectiveRole };
}
