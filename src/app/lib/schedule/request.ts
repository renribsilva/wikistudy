import type { SchedulableUnit } from "wikistudy-enem-trails";

/*
 * Valores provisórios: ainda não há onde o estudante informar disponibilidade,
 * idioma, prioridades e revisão.
 */
export const LANGUAGE = "en";
const TIME_ZONE = "America/Sao_Paulo";
const UTC_OFFSET = "-03:00";
const HORIZON_IN_DAYS = 14;
const STUDY_START = "19:00:00";
const STUDY_END = "21:00:00";
const PRIORITY = 60;
const REVIEW = { everyDays: 1, minDurationInMinutes: 30 };

/** Janelas de segunda a sexta, a partir do dia seguinte a `now`. */
export function buildAvailability(now: Date) {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
  }).format(now);

  const date = new Date(`${today}T00:00:00Z`);
  const days: { startDateTime: string; endDateTime: string }[] = [];

  for (let offset = 0; offset < HORIZON_IN_DAYS; offset++) {
    date.setUTCDate(date.getUTCDate() + 1);

    const weekday = date.getUTCDay();

    if (weekday === 0 || weekday === 6) {
      continue;
    }

    const day = date.toISOString().slice(0, 10);

    days.push({
      startDateTime: `${day}T${STUDY_START}${UTC_OFFSET}`,
      endDateTime: `${day}T${STUDY_END}${UTC_OFFSET}`,
    });
  }

  return days;
}

/** Corpo de `POST /v1/schedules` do serviço Timefold. */
export function buildScheduleRequest(
  now: Date,
  contentVersion: string,
  units: SchedulableUnit[],
) {
  return {
    config: {},
    modelInput: {
      contentVersion,
      timeConfiguration: {
        granularityInMinutes: 15,
        days: buildAvailability(now),
      },
      units: units.map((unit) => ({
        id: unit.id,
        minDurationInMinutes: unit.minDurationInMinutes,
        priority: PRIORITY,
        prerequisiteIds: unit.prerequisiteIds,
        pinned: false,
        curriculumPosition: unit.curriculumPosition,
      })),
      review: REVIEW,
    },
  };
}
