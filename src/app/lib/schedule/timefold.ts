import "server-only";

const TIMEOUT_IN_MS = 15_000;

/** Chamada a `/v1/schedules`. A chave da API fica só no servidor. */
export function timefoldFetch(
  path = "",
  init: RequestInit = {},
): Promise<Response> {
  const url = process.env.TIMEFOLD_URL?.trim().replace(/\/+$/, "");
  const apiKey = process.env.TIMEFOLD_API_KEY?.trim();

  if (!url || !apiKey) {
    throw new Error("TIMEFOLD_URL ou TIMEFOLD_API_KEY não configurada.");
  }

  return fetch(`${url}/v1/schedules${path}`, {
    ...init,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_IN_MS),
  });
}
