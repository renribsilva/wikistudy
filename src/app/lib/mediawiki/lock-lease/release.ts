import { and, eq, sql } from "drizzle-orm";
import { db } from "../../databases/wikistudy-database/db";
import { mediawikiAccountCreationLocks } from "../../databases/wikistudy-database/schema";
import {
  RELEASE_OPERATION_TIMEOUT_MS,
  RELEASE_STATEMENT_TIMEOUT_MS,
} from "../times";
import { awaitWithAbortSignal } from "./helpers/await-with-abort-signal";

export async function releaseDistributedCreationLock(
  userId: string,
  ownerToken: string,
  fencingToken: bigint,
): Promise<void> {
  const timeoutSignal = AbortSignal.timeout(RELEASE_OPERATION_TIMEOUT_MS);

  try {
    const rawTxPromise = db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT set_config(
          'statement_timeout',
          ${String(RELEASE_STATEMENT_TIMEOUT_MS)},
          true
        )`,
      );

      return tx
        .delete(mediawikiAccountCreationLocks)
        .where(
          and(
            eq(mediawikiAccountCreationLocks.userId, userId),
            eq(mediawikiAccountCreationLocks.ownerToken, ownerToken),
            eq(mediawikiAccountCreationLocks.fencingToken, fencingToken),
          ),
        );
    });

    // Evita rejeição não tratada caso o timeout aconteça primeiro.
    rawTxPromise.catch(() => {});

    await awaitWithAbortSignal(rawTxPromise, timeoutSignal);
  } catch (err) {
    console.warn("[MediaWiki] Falha ao liberar lock distribuído:", {
      userId,
      fencingToken: fencingToken.toString(),
      timeout: timeoutSignal.aborted,
      operationTimeoutMs: RELEASE_OPERATION_TIMEOUT_MS,
      statementTimeoutMs: RELEASE_STATEMENT_TIMEOUT_MS,
      err,
    });
  }
}
