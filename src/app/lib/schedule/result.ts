import type { ScheduleEvent, ScheduleStatusResponse } from "./types";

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

function endOf(start: string, minutes: number): string {
  return new Date(Date.parse(start) + minutes * 60_000).toISOString();
}

export type DescribeUnit = (id: string) => {
  title: string;
  description?: string;
  category: string;
};

export function toScheduleStatus(
  schedule: TimefoldSchedule,
  describeUnit: DescribeUnit,
): ScheduleStatusResponse {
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

  const events: ScheduleEvent[] = [];

  for (const unit of output.units) {
    const { startDateTime, allocatedDurationInMinutes: minutes } = unit;

    if (!startDateTime || !minutes) {
      continue;
    }

    const { title, ...extendedProps } = describeUnit(unit.id);

    events.push({
      id: unit.id,
      title,
      start: startDateTime,
      end: endOf(startDateTime, minutes),
      extendedProps,
    });
  }

  const scheduledUnits = events.length;
  let missedReviews = 0;

  for (const review of output.reviews ?? []) {
    if (!review.startDateTime) {
      missedReviews++;
      continue;
    }

    events.push({
      id: `review-${review.date}`,
      title: "Revisão espaçada",
      start: review.startDateTime,
      end: endOf(review.startDateTime, review.durationInMinutes),
      extendedProps: { category: "Revisão" },
    });
  }

  events.sort(
    (first, second) =>
      Date.parse(String(first.start)) - Date.parse(String(second.start)),
  );

  return {
    status: "completed",
    events,
    summary: {
      scheduledUnits,
      totalUnits: output.units.length,
      missedReviews,
      freeMinutes: output.freeMinutes ?? 0,
    },
  };
}
