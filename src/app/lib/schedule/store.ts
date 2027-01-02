import { and, asc, eq, gt } from "drizzle-orm";

import type { db as Database } from "@/app/lib/databases/wikistudy-database/db";
import {
  schedules,
  scheduleSessions,
} from "@/app/lib/databases/wikistudy-database/schema";

import type { PlannedSession } from "./result";

type Db = typeof Database;

export async function findSchedule(db: Db, userId: string) {
  const [schedule] = await db
    .select()
    .from(schedules)
    .where(eq(schedules.userId, userId))
    .limit(1);

  return schedule;
}

export function listSessions(db: Db, scheduleId: string) {
  return db
    .select()
    .from(scheduleSessions)
    .where(eq(scheduleSessions.scheduleId, scheduleId))
    .orderBy(asc(scheduleSessions.startsAt));
}

export async function listDoneUnitIds(db: Db, scheduleId: string) {
  const rows = await db
    .select({ unitId: scheduleSessions.unitId })
    .from(scheduleSessions)
    .where(
      and(
        eq(scheduleSessions.scheduleId, scheduleId),
        eq(scheduleSessions.status, "done"),
      ),
    );

  return rows.flatMap((row) => (row.unitId ? [row.unitId] : []));
}

/** Cria o cronograma ou anota o cálculo em andamento no existente. */
export async function savePendingJob(
  db: Db,
  values: typeof schedules.$inferInsert,
) {
  await db
    .insert(schedules)
    .values(values)
    .onConflictDoUpdate({
      target: schedules.userId,
      set: {
        contentVersion: values.contentVersion,
        pendingJobId: values.pendingJobId,
        updatedAt: new Date(),
      },
    });
}

/**
 * Encerra o cálculo `jobId`. Devolve `false` se outra consulta já o encerrou
 * ou se um pedido mais novo o substituiu.
 */
export async function clearPendingJob(
  db: Pick<Db, "update">,
  scheduleId: string,
  jobId: string,
): Promise<boolean> {
  const rows = await db
    .update(schedules)
    .set({ pendingJobId: null, updatedAt: new Date() })
    .where(and(eq(schedules.id, scheduleId), eq(schedules.pendingJobId, jobId)))
    .returning({ id: schedules.id });

  return rows.length > 0;
}

/**
 * Troca o plano futuro pelo resultado do cálculo. Ficam o passado, as sessões
 * fixas e as já marcadas como feitas ou puladas.
 */
export async function applySessions(
  db: Db,
  scheduleId: string,
  jobId: string,
  sessions: PlannedSession[],
  now: Date,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    // A atualização trava a linha: só uma consulta grava o resultado.
    if (!(await clearPendingJob(tx, scheduleId, jobId))) {
      return false;
    }

    await tx
      .delete(scheduleSessions)
      .where(
        and(
          eq(scheduleSessions.scheduleId, scheduleId),
          eq(scheduleSessions.status, "planned"),
          eq(scheduleSessions.locked, false),
          gt(scheduleSessions.startsAt, now),
        ),
      );

    const future = sessions.filter((session) => session.startsAt > now);

    if (future.length > 0) {
      await tx
        .insert(scheduleSessions)
        .values(future.map((session) => ({ ...session, scheduleId })));
    }

    return true;
  });
}
