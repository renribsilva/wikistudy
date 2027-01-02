import { NextRequest } from "next/server";

import { getSessionState } from "@/app/lib/authorization/dal";
import { db } from "@/app/lib/databases/wikistudy-database/db";
import {
  checkRateLimit,
  formatRetryAfter,
} from "@/app/lib/rate-limit/rate-limit";
import { buildCatalogRequest, describeUnit } from "@/app/lib/schedule/catalog";
import { DEFAULT_SETTINGS } from "@/app/lib/schedule/request";
import {
  toScheduleEvent,
  toSolverResult,
  type TimefoldSchedule,
} from "@/app/lib/schedule/result";
import {
  applySessions,
  clearPendingJob,
  findSchedule,
  listDoneUnitIds,
  listSessions,
  savePendingJob,
} from "@/app/lib/schedule/store";
import { timefoldFetch } from "@/app/lib/schedule/timefold";
import type { ScheduleStatusResponse } from "@/app/lib/schedule/types";
import { validateRequestOrigin } from "@/app/lib/security/request-origin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UNAUTHENTICATED = "Autenticação necessária.";

function fail(error: string, status: number, headers?: HeadersInit) {
  return Response.json({ error }, { status, headers });
}

/**
 * Consulta o cálculo pendente e, se terminou, grava o resultado. Com o
 * serviço fora do ar, o pedido continua pendente.
 */
async function resolvePendingJob(scheduleId: string, jobId: string) {
  try {
    const response = await timefoldFetch(`/${encodeURIComponent(jobId)}`);

    // O serviço guarda os resultados por um tempo limitado.
    if (response.status === 404) {
      await clearPendingJob(db, scheduleId, jobId);
      return { status: "failed" as const };
    }

    if (!response.ok) {
      console.error("[schedule] Timefold respondeu:", response.status);
      return { status: "solving" as const };
    }

    const result = toSolverResult(
      (await response.json()) as TimefoldSchedule,
      describeUnit,
    );

    if (result.status === "failed") {
      await clearPendingJob(db, scheduleId, jobId);
    }

    if (result.status === "completed") {
      const { sessions } = result;
      await applySessions(db, scheduleId, jobId, sessions, new Date());
    }

    return result;
  } catch (err) {
    console.error("[schedule] falha ao consultar:", err);
    return { status: "solving" as const };
  }
}

/** Cronograma gravado do estudante, como eventos do calendário. */
export async function GET() {
  try {
    const session = await getSessionState();

    if (session.status !== "valid") {
      return fail(UNAUTHENTICATED, 401);
    }

    const schedule = await findSchedule(db, session.user.id);
    let body: ScheduleStatusResponse = { status: "empty", events: [] };

    if (schedule) {
      const result = schedule.pendingJobId
        ? await resolvePendingJob(schedule.id, schedule.pendingJobId)
        : undefined;

      const rows = await listSessions(db, schedule.id);

      body = {
        status: result?.status ?? (rows.length ? "completed" : "empty"),
        events: rows.map((row) => toScheduleEvent(row, describeUnit)),
        summary: result?.status === "completed" ? result.summary : undefined,
      };
    }

    return Response.json(body, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[schedule] falha ao carregar:", err);

    return fail("Não foi possível carregar o cronograma.", 500);
  }
}

/** Pede um cálculo novo ao Timefold; o resultado é gravado pelo `GET`. */
export async function POST(request: NextRequest) {
  const originError = validateRequestOrigin(request);

  if (originError) {
    return originError;
  }

  const unavailable = "Não foi possível gerar o cronograma agora.";

  try {
    const session = await getSessionState();

    if (session.status !== "valid") {
      return fail(UNAUTHENTICATED, 401);
    }

    const userId = session.user.id;

    // Cada pedido ocupa o solver por um bom tempo.
    const rateLimit = await checkRateLimit({
      action: "schedule-generate",
      scope: "user",
      identifier: userId,
      max: 5,
      windowSeconds: 600,
    });

    if (!rateLimit.allowed) {
      const { retryAfterSeconds } = rateLimit;

      return fail(
        `Limite de requisições atingido. Tente novamente em ${formatRetryAfter(retryAfterSeconds)}.`,
        429,
        { "Retry-After": String(retryAfterSeconds) },
      );
    }

    const schedule = await findSchedule(db, userId);
    const settings = schedule ?? DEFAULT_SETTINGS;
    const doneIds = schedule ? await listDoneUnitIds(db, schedule.id) : [];
    const body = buildCatalogRequest(new Date(), settings, doneIds);

    const response = await timefoldFetch("", {
      method: "POST",
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      console.error(
        "[schedule] Timefold recusou o pedido:",
        response.status,
        await response.text(),
      );

      return fail(unavailable, 502);
    }

    const { id } = (await response.json()) as { id: string };

    await savePendingJob(db, {
      userId,
      contentVersion: body.modelInput.contentVersion,
      language: settings.language,
      timeZone: settings.timeZone,
      availability: settings.availability,
      reviewEveryDays: settings.reviewEveryDays,
      reviewMinutes: settings.reviewMinutes,
      reviewStartTime: settings.reviewStartTime,
      pendingJobId: id,
    });

    return new Response(null, { status: 202 });
  } catch (err) {
    console.error("[schedule] falha ao enviar o pedido:", err);

    return fail(unavailable, 502);
  }
}
