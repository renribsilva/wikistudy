import type { SchedulableUnit } from "wikistudy-enem-trails";

export interface ScheduleSettings {
  language: "en" | "es";
  timeZone: string;
  availability: { weekday: number; start: string; end: string }[];
  reviewEveryDays: number;
  reviewMinutes: number;
  reviewStartTime: string | null;
}

/*
 * Valores de quem ainda não tem cronograma: não há tela para o estudante
 * informar disponibilidade, idioma e revisão.
 */
export const DEFAULT_SETTINGS: ScheduleSettings = {
  language: "en",
  timeZone: "America/Sao_Paulo",
  availability: [1, 2, 3, 4, 5].map((weekday) => ({
    weekday,
    start: "19:00",
    end: "21:00",
  })),
  reviewEveryDays: 1,
  reviewMinutes: 30,
  reviewStartTime: null,
};

const HORIZON_IN_DAYS = 14;
const PRIORITY = 60;

/** Deslocamento do fuso na data, como `-03:00`. */
function utcOffset(timeZone: string, date: Date): string {
  const name = new Intl.DateTimeFormat("en-US", {
    timeZone,
    timeZoneName: "longOffset",
  })
    .formatToParts(date)
    .find((part) => part.type === "timeZoneName")?.value;

  return name?.replace("GMT", "") || "+00:00";
}

/** Janelas das próximas semanas, a partir do dia seguinte a `now`. */
export function buildAvailability(now: Date, settings: ScheduleSettings) {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: settings.timeZone,
  }).format(now);

  const date = new Date(`${today}T12:00:00Z`);
  const days: {
    startDateTime: string;
    endDateTime: string;
    reviewStartDateTime: string | null;
  }[] = [];

  for (let offset = 0; offset < HORIZON_IN_DAYS; offset++) {
    date.setUTCDate(date.getUTCDate() + 1);

    const day = date.toISOString().slice(0, 10);
    const zone = utcOffset(settings.timeZone, date);
    const at = (time: string) => `${day}T${time}:00${zone}`;

    for (const window of settings.availability) {
      if (window.weekday !== date.getUTCDay()) {
        continue;
      }

      days.push({
        startDateTime: at(window.start),
        endDateTime: at(window.end),
        reviewStartDateTime: settings.reviewStartTime
          ? at(settings.reviewStartTime)
          : null,
      });
    }
  }

  return days;
}

/** Corpo de `POST /v1/schedules` do serviço Timefold. */
export function buildScheduleRequest(
  now: Date,
  contentVersion: string,
  units: SchedulableUnit[],
  settings: ScheduleSettings,
) {
  return {
    config: {},
    modelInput: {
      contentVersion,
      timeConfiguration: {
        granularityInMinutes: 15,
        days: buildAvailability(now, settings),
      },
      units: units.map((unit) => ({
        id: unit.id,
        minDurationInMinutes: unit.minDurationInMinutes,
        priority: PRIORITY,
        prerequisiteIds: unit.prerequisiteIds,
        pinned: false,
        curriculumPosition: unit.curriculumPosition,
      })),
      review: {
        everyDays: settings.reviewEveryDays,
        minDurationInMinutes: settings.reviewMinutes,
      },
    },
  };
}
