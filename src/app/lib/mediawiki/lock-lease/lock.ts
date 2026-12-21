import "server-only";

import crypto from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { db } from "@/app/lib/databases/mediawiki-database/db";
import { mediawikiAccountCreationLocks } from "@/app/lib/databases/mediawiki-database/schema";
import { allocateNextFencingToken } from "./helpers/lock-helpers";
import { AcquiredLock } from "./classes-types";
import {
  ACQUIRE_OPERATION_TIMEOUT_MS,
  ACQUIRE_STATEMENT_TIMEOUT_MS,
  CREATION_LOCK_TTL_MS,
} from "../times";
import { awaitWithAbortSignal } from "./helpers/await-with-abort-signal";

const EXPIRES_AT_MS_EXPR = sql<
  number | string | bigint
>`(EXTRACT(EPOCH FROM ${mediawikiAccountCreationLocks.expiresAt}) * 1000)::bigint`;

function parseEpochMsOrThrow(raw: unknown): number {
  if (typeof raw === "boolean" || raw === null || raw === undefined) {
    throw new Error(
      "Expiração inválida retornada pelo PostgreSQL ao adquirir o lock.",
    );
  }

  const parsed = typeof raw === "bigint" ? Number(raw) : Number(raw);

  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(
      "Expiração inválida retornada pelo PostgreSQL ao adquirir o lock.",
    );
  }

  return parsed;
}

export async function acquireDistributedCreationLock(
  userId: string,
  ttlMs = CREATION_LOCK_TTL_MS,
): Promise<AcquiredLock> {
  const ownerToken = crypto.randomUUID();
  const nextExpiresAtSql = sql`clock_timestamp() + (${ttlMs} * interval '1 millisecond')`;

  if (!Number.isSafeInteger(ttlMs) || ttlMs <= 0) {
    throw new Error("TTL do lock deve ser um inteiro positivo.");
  }

  const timeoutSignal = AbortSignal.timeout(ACQUIRE_OPERATION_TIMEOUT_MS);

  const txPromise = db.transaction(
    async (tx) => {
      await tx.execute(
        sql`SELECT set_config(
          'statement_timeout',
          ${String(ACQUIRE_STATEMENT_TIMEOUT_MS)},
          true
        )`,
      );

      const existingRows = await tx
        .select({
          userId: mediawikiAccountCreationLocks.userId,
          fencingToken: mediawikiAccountCreationLocks.fencingToken,
          isExpired: sql<boolean>`${mediawikiAccountCreationLocks.expiresAt} <= clock_timestamp()`,
        })
        .from(mediawikiAccountCreationLocks)
        .where(eq(mediawikiAccountCreationLocks.userId, userId))
        .for("update")
        .limit(1);

      const existing = existingRows[0];

      // Impede requisições simultâneas enquanto o lease ainda estiver válido.
      if (existing && !existing.isExpired) {
        return {
          acquired: false as const,
          ownerToken,
          fencingToken: BigInt(existing.fencingToken),
        };
      }

      // Aloca um novo token monotônico para a tentativa atual.
      const fencingToken = await allocateNextFencingToken(userId, tx);

      // Reaproveita/substitui o registro existente cuja expiração já passou.
      if (existing) {
        const updated = await tx
          .update(mediawikiAccountCreationLocks)
          .set({
            ownerToken,
            fencingToken,
            expiresAt: nextExpiresAtSql,
          })
          .where(eq(mediawikiAccountCreationLocks.userId, userId))
          .returning({
            userId: mediawikiAccountCreationLocks.userId,
            expiresAtMs: EXPIRES_AT_MS_EXPR,
          });

        const updatedRow = updated[0];

        if (!updatedRow) {
          return {
            acquired: false as const,
            ownerToken,
            fencingToken: BigInt(0),
          };
        }

        return {
          acquired: true as const,
          ownerToken,
          fencingToken,
          expiresAtMs: parseEpochMsOrThrow(updatedRow.expiresAtMs),
        };
      }

      // Insere o registro quando ainda não há linha para o userId.
      const inserted = await tx
        .insert(mediawikiAccountCreationLocks)
        .values({
          userId,
          ownerToken,
          fencingToken,
          expiresAt: nextExpiresAtSql,
        })
        .onConflictDoNothing({
          target: mediawikiAccountCreationLocks.userId,
        })
        .returning({
          userId: mediawikiAccountCreationLocks.userId,
          expiresAtMs: EXPIRES_AT_MS_EXPR,
        });

      const insertedRow = inserted[0];

      if (insertedRow) {
        return {
          acquired: true as const,
          ownerToken,
          fencingToken,
          expiresAtMs: parseEpochMsOrThrow(insertedRow.expiresAtMs),
        };
      }

      // Outra transação venceu o conflito de
      // inserção: consulta o token vigente.
      const [winner] = await tx
        .select({
          fencingToken: mediawikiAccountCreationLocks.fencingToken,
        })
        .from(mediawikiAccountCreationLocks)
        .where(eq(mediawikiAccountCreationLocks.userId, userId))
        .limit(1);

      return {
        acquired: false as const,
        ownerToken,
        fencingToken: winner ? BigInt(winner.fencingToken) : BigInt(0),
      };
    },
    { isolationLevel: "read committed" },
  );

  // Evita rejeição não tratada caso o timeout aconteça primeiro.
  txPromise.catch(() => {});

  return await awaitWithAbortSignal(txPromise, timeoutSignal);
}
