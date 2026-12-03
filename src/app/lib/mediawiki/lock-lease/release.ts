import { and, eq } from "drizzle-orm";
import { db } from "../../database/db";
import { mediawikiAccountCreationLocks } from "../../database/schema";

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
