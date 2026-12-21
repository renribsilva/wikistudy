import { mediawikiAccountCreationLocks } from "@/app/lib/databases/mediawiki-database/schema";
import { db } from "@/app/lib/databases/mediawiki-database/db";
import { and, eq, sql } from "drizzle-orm";
import { LeaseGuard } from "../classes-types";
import { fetchMediaWikiUserId } from "../auth-account/mw-bureau";
import { CLOCK_READ_STATEMENT_TIMEOUT_MS } from "../times";
import {
  DistributedLockLostError,
  LockClock,
} from "../lock-lease/classes-types";
import { DbTransaction } from "./classes-types";
import {
  normalizePositiveMwUserId,
  runWithLease,
} from "./helpers/account-flow-helpers";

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
        sql`${mediawikiAccountCreationLocks.expiresAt} > clock_timestamp()`,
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

//Resultado confirmado com api/test-db-clock
export const postgresClock: LockClock = {
  async nowMs(): Promise<number> {
    const rawResult = await db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT set_config(
          'statement_timeout',
          ${String(CLOCK_READ_STATEMENT_TIMEOUT_MS)},
          true
        )`,
      );

      return tx.execute<{ now_ms: string | number }>(
        sql`SELECT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::bigint AS now_ms`,
      );
    });

    const firstRow = Array.isArray(rawResult)
      ? rawResult[0]
      : (rawResult as { rows?: Array<{ now_ms?: string | number }> }).rows?.[0];

    const parsed = Number(firstRow?.now_ms);

    if (!Number.isFinite(parsed)) {
      throw new Error("Horário inválido retornado pelo PostgreSQL.");
    }

    return parsed;
  },
};
