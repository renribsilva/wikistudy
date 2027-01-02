import { getSessionState } from "@/app/lib/authorization/dal";
import { describeUnit } from "@/app/lib/schedule/catalog";
import {
  toScheduleStatus,
  type TimefoldSchedule,
} from "@/app/lib/schedule/result";
import { timefoldFetch } from "@/app/lib/schedule/timefold";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UNAVAILABLE = "Não foi possível consultar o cronograma agora.";

/** Situação da solução e, quando pronta, os eventos do calendário. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await getSessionState();

    if (session.status !== "valid") {
      return Response.json(
        { error: "Autenticação necessária." },
        { status: 401 },
      );
    }

    const { id } = await params;

    // O id entra na URL do serviço: só aceita o formato que ele gera.
    if (!/^[A-Za-z0-9-]{1,64}$/.test(id)) {
      return Response.json({ error: "Id inválido." }, { status: 400 });
    }

    const response = await timefoldFetch(`/${id}`);

    if (response.status === 404) {
      return Response.json(
        { error: "Cronograma não encontrado." },
        { status: 404 },
      );
    }

    if (!response.ok) {
      console.error("[schedule] Timefold respondeu:", response.status);

      return Response.json({ error: UNAVAILABLE }, { status: 502 });
    }

    const schedule = (await response.json()) as TimefoldSchedule;

    return Response.json(toScheduleStatus(schedule, describeUnit), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("[schedule] falha ao consultar:", err);

    return Response.json({ error: UNAVAILABLE }, { status: 502 });
  }
}
