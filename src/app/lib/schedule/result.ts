import type { ScheduleEvent, ScheduleSummary } from "./types";

/** Campos usados da resposta de `GET /v1/schedules/{id}`. */
export interface TimefoldSchedule {
  metadata?: { solverStatus?: string; score?: string };
  modelOutput?: {
    units?: {
      id: string;
      startDateTime?: string | null;
      allocatedDurationInMinutes?: number;
    }[];
    reviews?: {
      date: string;
      startDateTime?: string | null;
      durationInMinutes: number;
    }[];
    freeMinutes?: number;
  };
}

export type DescribeUnit = (id: string) => {
  title: string;
  description?: string;
  category: string;
};

/** Sessão como é gravada no banco. */
export interface PlannedSession {
  unitId: string | null;
  kind: "study" | "review" | "custom";
  title: string;
  startsAt: Date;
  durationMinutes: number;
}

export type SolverResult =
  | { status: "solving" }
  | { status: "failed" }
  | {
      status: "completed";
      sessions: PlannedSession[];
      summary: ScheduleSummary;
    };

export function toSolverResult(
  schedule: TimefoldSchedule,
  describeUnit: DescribeUnit,
): SolverResult {
  const { solverStatus = "", score = "" } = schedule.metadata ?? {};

  if (/FAILED|INVALID/.test(solverStatus)) {
    return { status: "failed" };
  }

  if (solverStatus !== "SOLVING_COMPLETED") {
    return { status: "solving" };
  }

  const output = schedule.modelOutput;

  // Parte rígida negativa: a solução viola uma regra obrigatória.
  if (!output?.units || score.startsWith("-")) {
    return { status: "failed" };
  }

  const sessions: PlannedSession[] = [];

  for (const unit of output.units) {
    const { startDateTime, allocatedDurationInMinutes: minutes } = unit;

    if (!startDateTime || !minutes) {
      continue;
    }

    sessions.push({
      unitId: unit.id,
      kind: "study",
      title: describeUnit(unit.id).title,
      startsAt: new Date(startDateTime),
      durationMinutes: minutes,
    });
  }

  const scheduledUnits = sessions.length;
  let missedReviews = 0;

  for (const review of output.reviews ?? []) {
    if (!review.startDateTime) {
      missedReviews++;
      continue;
    }

    sessions.push({
      unitId: null,
      kind: "review",
      title: "Revisão espaçada",
      startsAt: new Date(review.startDateTime),
      durationMinutes: review.durationInMinutes,
    });
  }

  return {
    status: "completed",
    sessions,
    summary: {
      scheduledUnits,
      totalUnits: output.units.length,
      missedReviews,
      freeMinutes: output.freeMinutes ?? 0,
    },
  };
}

/** Sessão gravada, no formato do calendário. */
export function toScheduleEvent(
  session: PlannedSession & { id: string },
  describeUnit: DescribeUnit,
): ScheduleEvent {
  const { id, unitId, kind, title, startsAt, durationMinutes } = session;
  const { description, category } = unitId
    ? describeUnit(unitId)
    : {
        description: undefined,
        category: kind === "review" ? "Revisão" : "Atividade",
      };

  return {
    id,
    title,
    start: startsAt.toISOString(),
    end: new Date(startsAt.getTime() + durationMinutes * 60_000).toISOString(),
    extendedProps: { description, category },
  };
}
