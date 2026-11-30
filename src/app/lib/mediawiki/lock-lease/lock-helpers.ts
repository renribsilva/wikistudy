import { sql } from "drizzle-orm";
import { db } from "../../database/db";
import { mediawikiAccountFencingCounters } from "../../database/schema";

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
  if (typeof token === "bigint") {
    return token;
  }
  return BigInt(token ?? 1);
}
