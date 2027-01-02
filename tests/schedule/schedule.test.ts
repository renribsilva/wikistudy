import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildAvailability,
  buildScheduleRequest,
  DEFAULT_SETTINGS,
} from "../../src/app/lib/schedule/request";
import {
  toScheduleEvent,
  toSolverResult,
} from "../../src/app/lib/schedule/result";

// Sexta-feira, 01/01/2027, 23h em São Paulo (já é sábado em UTC).
const NOW = new Date("2027-01-02T02:00:00Z");

const UNIT = {
  id: "a",
  type: "topic" as const,
  minDurationInMinutes: 30,
  skills: [],
  prerequisiteIds: [],
  curriculumPosition: {
    areaId: "LC",
    areaOrder: 1,
    moduleId: "m",
    moduleOrder: 1,
    themeId: "t",
    themeOrder: 1,
    thematicUnitId: "u",
    thematicUnitOrder: 1,
  },
};

const describeUnit = () => ({ title: "Título", category: "Tópico" });

describe("buildScheduleRequest", () => {
  it("usa os dias úteis das duas semanas seguintes", () => {
    const days = buildAvailability(NOW, DEFAULT_SETTINGS);

    assert.equal(days.length, 10);
    assert.equal(days[0].startDateTime, "2027-01-04T19:00:00-03:00");
    assert.equal(days[9].endDateTime, "2027-01-15T21:00:00-03:00");
  });

  it("envia as unidades com prioridade igual", () => {
    const { modelInput } = buildScheduleRequest(
      NOW,
      "1.0.0",
      [UNIT],
      DEFAULT_SETTINGS,
    );

    assert.deepEqual(modelInput.units, [
      {
        id: "a",
        minDurationInMinutes: 30,
        priority: 60,
        prerequisiteIds: [],
        pinned: false,
        curriculumPosition: UNIT.curriculumPosition,
      },
    ]);
  });
});

describe("toSolverResult", () => {
  it("acompanha a situação do solver", () => {
    const status = (solverStatus: string) =>
      toSolverResult({ metadata: { solverStatus } }, describeUnit).status;

    assert.equal(status("SOLVING_ACTIVE"), "solving");
    assert.equal(status("SOLVING_FAILED"), "failed");
  });

  it("transforma sessões e revisões em eventos", () => {
    const schedule = {
      metadata: { solverStatus: "SOLVING_COMPLETED", score: "0hard/0medium" },
      modelOutput: {
        units: [
          {
            id: UNIT.id,
            startDateTime: "2027-01-04T19:30:00-03:00",
            allocatedDurationInMinutes: 30,
          },
          { id: "sem-horario", allocatedDurationInMinutes: 0 },
        ],
        reviews: [
          {
            date: "2027-01-04",
            startDateTime: "2027-01-04T19:00:00-03:00",
            durationInMinutes: 30,
          },
          { date: "2027-01-05", durationInMinutes: 30 },
        ],
        freeMinutes: 60,
      },
    };

    const result = toSolverResult(schedule, describeUnit);

    assert.ok(result.status === "completed");
    assert.deepEqual(
      result.sessions.map((session) => [session.kind, session.unitId]),
      [
        ["study", UNIT.id],
        ["review", null],
      ],
    );
    assert.deepEqual(result.summary, {
      scheduledUnits: 1,
      totalUnits: 2,
      missedReviews: 1,
      freeMinutes: 60,
    });

    const event = toScheduleEvent(
      { id: "s", ...result.sessions[0] },
      describeUnit,
    );

    assert.equal(event.title, "Título");
    assert.equal(event.end, "2027-01-04T23:00:00.000Z");
  });
});
