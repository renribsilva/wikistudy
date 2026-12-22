import {
  mediawikiAccountCreationLocks,
  mediawikiAccountPending,
} from "@/app/lib/databases/wikistudy-database/schema";
import { LeaseGuard } from "../../classes-types";
import { DbTransaction } from "../classes-types";
import { assertLeaseTokenActiveInTx } from "../account-fetch";
import { and, eq, isNull, lte, or } from "drizzle-orm";
import { DistributedLockLostError } from "../../lock-lease/classes-types";

export function normalizeMwUserIdToBigInt(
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

export async function deletePendingAccountInsideTx(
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
    .where(eq(mediawikiAccountCreationLocks.userId, userId))
    .for("update")
    .limit(1);

  if (!activeLock || BigInt(activeLock.fencingToken) !== lease.fencingToken) {
    throw new DistributedLockLostError();
  }

  // Garante que nunca apagaremos uma pendência criada/assumida por um
  // fencingToken mais recente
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
