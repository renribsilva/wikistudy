import type { ExtratorOpcoes, ParseApiResponse, RespostaPagina } from "./types";

export const USER_AGENT_PADRAO =
  process.env.WIKI_USER_AGENT ?? "WikiStudyApp/1.0 (contato@exemplo.com)";

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function fetchComRetry(
  url: URL,
  opc: Required<Omit<ExtratorOpcoes, "fetchImpl">> & {
    fetchImpl: typeof fetch;
  },
): Promise<Response> {
  let ultimoErro: unknown;

  for (let t = 1; t <= opc.tentativas; t++) {
    try {
      const res = await opc.fetchImpl(url, {
        headers: { "User-Agent": opc.userAgent },
        signal: AbortSignal.timeout(opc.timeoutMs),
      });

      const retentavel = res.status === 429 || res.status >= 500;

      if (!retentavel || t === opc.tentativas) {
        return res;
      }
    } catch (err) {
      ultimoErro = err;

      if (t === opc.tentativas) {
        throw err;
      }
    }

    await esperar(opc.esperaBaseMs * 2 ** (t - 1));
  }

  throw ultimoErro instanceof Error ? ultimoErro : new Error("Falha de rede.");
}

export async function buscarPagina(
  titulo: string,
  opc: Parameters<typeof fetchComRetry>[1],
): Promise<RespostaPagina> {
  const url = new URL("https://pt.wiktionary.org/w/api.php");

  url.search = new URLSearchParams({
    action: "parse",
    page: titulo,
    prop: "text|sections",
    redirects: "1",
    format: "json",
    formatversion: "2",
  }).toString();

  let res: Response;

  try {
    res = await fetchComRetry(url, opc);
  } catch (err) {
    return {
      tipo: "erro",
      status: "erro_rede",
      erro: err instanceof Error ? err.message : "Falha de rede.",
    };
  }

  if (!res.ok) {
    return {
      tipo: "erro",
      status: "erro_rede",
      erro: `Erro HTTP ${res.status} ao consultar o Wikcionário.`,
    };
  }

  let data: ParseApiResponse;

  try {
    data = (await res.json()) as ParseApiResponse;
  } catch {
    return {
      tipo: "erro",
      status: "erro_parse",
      erro: "Resposta JSON inválida do Wikcionário.",
    };
  }

  if (data.error) {
    const inexistente =
      data.error.code === "missingtitle" || data.error.code === "invalidtitle";

    const info = data.error.info ?? `Palavra "${titulo}" não encontrada.`;

    return {
      tipo: "erro",
      status: inexistente ? "nao_encontrada" : "erro_rede",
      erro: info,
    };
  }

  return { tipo: "ok", data };
}

export async function buscarHtmlSecao(
  titulo: string,
  indice: string,
  opc: Parameters<typeof fetchComRetry>[1],
): Promise<string> {
  const url = new URL("https://pt.wiktionary.org/w/api.php");

  url.search = new URLSearchParams({
    action: "parse",
    page: titulo,
    prop: "text",
    section: indice,
    redirects: "1",
    format: "json",
    formatversion: "2",
  }).toString();

  const res = await fetchComRetry(url, opc);

  if (!res.ok) {
    throw new Error(`Erro HTTP ${res.status} ao buscar seção ${indice}.`);
  }

  const data = (await res.json()) as ParseApiResponse;

  if (data.error) {
    throw new Error(data.error.info ?? `Erro ao buscar seção ${indice}.`);
  }

  return data.parse?.text ?? "";
}
