import { NextRequest } from "next/server";

import { getSessionState } from "@/app/lib/authorization/dal";
import {
  checkRateLimit,
  formatRetryAfter,
} from "@/app/lib/rate-limit/rate-limit";
import { buildCatalogRequest } from "@/app/lib/schedule/catalog";
import { timefoldFetch } from "@/app/lib/schedule/timefold";
import { validateRequestOrigin } from "@/app/lib/security/request-origin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UNAVAILABLE = "Não foi possível gerar o cronograma agora.";

/** Envia o pedido ao Timefold e devolve o id para acompanhar a solução. */
export async function POST(request: NextRequest) {
  const originError = validateRequestOrigin(request);

  if (originError) {
    return originError;
  }

  try {
    const session = await getSessionState();

    if (session.status !== "valid") {
      return Response.json(
        { error: "Autenticação necessária." },
        { status: 401 },
      );
    }

    // Cada pedido ocupa o solver por um bom tempo.
    const rateLimit = await checkRateLimit({
      action: "schedule-generate",
      scope: "user",
      identifier: String(session.user.id),
      max: 5,
      windowSeconds: 600,
    });

    if (!rateLimit.allowed) {
      return Response.json(
        {
          error: `Limite de requisições atingido. Tente novamente em ${formatRetryAfter(rateLimit.retryAfterSeconds)}.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(rateLimit.retryAfterSeconds) },
        },
      );
    }

    const response = await timefoldFetch("", {
      method: "POST",
      body: JSON.stringify(buildCatalogRequest(new Date())),
    });

    if (!response.ok) {
      console.error(
        "[schedule] Timefold recusou o pedido:",
        response.status,
        await response.text(),
      );

      return Response.json({ error: UNAVAILABLE }, { status: 502 });
    }

    const { id } = (await response.json()) as { id: string };

    return Response.json(
      { id },
      { status: 202, headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error("[schedule] falha ao enviar o pedido:", err);

    return Response.json({ error: UNAVAILABLE }, { status: 502 });
  }
}
