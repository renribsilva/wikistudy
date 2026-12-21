import { db } from "@/app/lib/databases/mediawiki-database/db";
import { mediawikiAccountFencingCounters } from "@/app/lib/databases/mediawiki-database/schema";
import { sql } from "drizzle-orm";

export async function allocateNextFencingToken(
  userId: string,
  executor: Pick<typeof db, "insert"> = db,
): Promise<bigint> {
  const now = new Date();
  const rows = await executor
    .insert(mediawikiAccountFencingCounters)
    .values({
      userId,
      lastFencingToken: BigInt(1),
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: mediawikiAccountFencingCounters.userId,
      set: {
        lastFencingToken: sql`${mediawikiAccountFencingCounters.lastFencingToken} + 1`,
        updatedAt: now,
      },
    })
    .returning({
      token: mediawikiAccountFencingCounters.lastFencingToken,
    });

  const token = rows[0]?.token;

  if (token === undefined || token === null) {
    throw new Error("Não foi possível alocar o fencing token.");
  }

  return BigInt(token);
}
