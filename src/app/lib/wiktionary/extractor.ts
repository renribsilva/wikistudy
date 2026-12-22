import * as cheerio from "cheerio";

import type { ExtratorOpcoes, VerbeteCompleto } from "./types";

import { normalizar, sanitizarHtml } from "./text";

import { USER_AGENT_PADRAO, buscarPagina } from "./wiktionary-api";

import { montarSecoes } from "./sections";
import { getHiddenSections } from "./hidden-sections-cache";

function normalizarSecao(nome: string): string {
  return normalizar(nome)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function criarResultadoVazio(
  palavra: string,
  erro?: string,
  redirecionamento?: string,
): VerbeteCompleto {
  return {
    palavra: palavra.trim(),
    encontrada: false,
    ...(redirecionamento ? { redirecionamento } : {}),
    secoes: [],
    ...(erro ? { erro } : {}),
  };
}

export async function extrairVerbetePT(
  palavra: string,
  opcoes: ExtratorOpcoes = {},
): Promise<VerbeteCompleto> {
  const termo = palavra.trim();

  if (!termo) {
    return criarResultadoVazio("", "Palavra vazia.");
  }

  const opc = {
    fetchImpl: opcoes.fetchImpl ?? fetch,
    userAgent: opcoes.userAgent ?? USER_AGENT_PADRAO,
    timeoutMs: opcoes.timeoutMs ?? 10_000,
    tentativas: opcoes.tentativas ?? 3,
    esperaBaseMs: opcoes.esperaBaseMs ?? 500,
  };

  let resp = await buscarPagina(termo, opc);

  // O Wikcionário diferencia maiúsculas: "Abrigo" -> tenta "abrigo".
  const minusculo = termo.toLowerCase();

  if (
    resp.tipo === "erro" &&
    resp.status === "nao_encontrada" &&
    minusculo !== termo
  ) {
    const alt = await buscarPagina(minusculo, opc);

    if (alt.tipo === "ok") {
      resp = alt;
    }
  }

  if (resp.tipo === "erro") {
    return criarResultadoVazio(termo, resp.erro);
  }

  const { data } = resp;

  const tituloPagina =
    typeof data.parse?.title === "string" ? data.parse.title : termo;

  const htmlBruto = data.parse?.text;

  if (typeof htmlBruto !== "string" || !htmlBruto.trim()) {
    return criarResultadoVazio(
      tituloPagina,
      "O Wikcionário não retornou o HTML da página.",
    );
  }

  const sectionsApi = Array.isArray(data.parse?.sections)
    ? data.parse.sections
    : [];

  if (sectionsApi.length === 0) {
    return criarResultadoVazio(
      tituloPagina,
      "Nenhuma seção encontrada na resposta do Wikcionário.",
    );
  }

  const alvoApi = data.parse?.redirects?.[0]?.to;

  const redirecionamento =
    alvoApi ||
    (tituloPagina.toLowerCase() !== termo.toLowerCase() &&
    tituloPagina.toLowerCase() !== minusculo
      ? tituloPagina
      : undefined);

  const $ = cheerio.load(htmlBruto);

  const secoesMontadas = montarSecoes($, sectionsApi);

  const secoesOcultas = await getHiddenSections();

  const secoes = secoesMontadas
    .filter((secao) => !secoesOcultas.has(normalizarSecao(secao.titulo)))
    .map((secao) => ({
      ...secao,
      html: sanitizarHtml(secao.html),
    }));

  return {
    palavra: tituloPagina,
    encontrada: true,
    ...(redirecionamento ? { redirecionamento } : {}),
    secoes,
  };
}
