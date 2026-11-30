import "server-only";

import crypto from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/app/lib/database/db";
import { mediawikiAccountCreationLocks } from "@/app/lib/database/schema";
import { allocateNextFencingToken } from "./lock-helpers";
import { AcquiredLock } from "./classes-types";
import { CREATION_LOCK_TTL_MS } from "../times";

export async function acquireDistributedCreationLock(
  userId: string,
  ttlMs = CREATION_LOCK_TTL_MS,
): Promise<AcquiredLock> {
  const ownerToken = crypto.randomUUID();

  return db.transaction(async (tx) => {
    const existingRows = await tx
      .select({
        id: mediawikiAccountCreationLocks.id,
        fencingToken: mediawikiAccountCreationLocks.fencingToken,
        isExpired: sql<boolean>`${mediawikiAccountCreationLocks.expiresAt} <= now()`,
      })
      .from(mediawikiAccountCreationLocks)
      .where(eq(mediawikiAccountCreationLocks.userId, userId))
      //bloqueia a linha consultada para que outra
      //transação não possa modificá-la simultaneamente.
      .for("update")
      .limit(1);

    const existing = existingRows[0];

    //impossibilita que um user faça requisições simultâneas
    if (existing && !existing.isExpired) {
      return {
        acquired: false,
        ownerToken,
        fencingToken: BigInt(existing.fencingToken),
      };
    }

    //gera um contrato para o requisitor
    const fencingToken = await allocateNextFencingToken(userId, tx);

    //atualiza o contrato do requisitor cuja permissão expirou
    if (existing) {
      const updated = await tx
        .update(mediawikiAccountCreationLocks)
        .set({
          ownerToken,
          fencingToken,
          expiresAt: sql`now() + (${ttlMs} * interval '1 millisecond')`,
        })
        .where(
          and(
            eq(mediawikiAccountCreationLocks.userId, userId),
            sql`${mediawikiAccountCreationLocks.expiresAt} <= now()`,
          ),
        )
        .returning({ id: mediawikiAccountCreationLocks.id });

      return {
        acquired: updated.length > 0,
        ownerToken,
        fencingToken,
      };
    }

    //insere o requisitor na tabela se não houver registro
    const inserted = await tx
      .insert(mediawikiAccountCreationLocks)
      .values({
        userId,
        ownerToken,
        fencingToken,
        expiresAt: sql`now() + (${ttlMs} * interval '1 millisecond')`,
      })
      .onConflictDoNothing({
        target: mediawikiAccountCreationLocks.userId,
      })
      .returning({ id: mediawikiAccountCreationLocks.id });

    return {
      acquired: inserted.length > 0,
      ownerToken,
      fencingToken,
    };
  });
}
