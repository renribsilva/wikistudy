import * as cheerio from "cheerio";
import type { AnyNode } from "domhandler";

import type {
  ExtratorOpcoes,
  SectionApi,
  SecaoWiktionary,
  VerbeteCompleto,
} from "./types";

import { USER_AGENT_PADRAO, buscarPagina } from "./wiktionary-api";

import { construirArvoreSecoes, mapearHeadings } from "./sections";

import { limparTexto, normalizar, sanitizarHtml } from "./text";

import { getHiddenSections } from "./hidden-sections-cache";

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

/**
 * Localiza o elemento HTML correspondente a uma seção da API.
 */
function localizarHeading(
  $: cheerio.CheerioAPI,
  wrapper: cheerio.Cheerio<AnyNode>,
  secao: SectionApi,
): cheerio.Cheerio<AnyNode> | null {
  let encontrado: cheerio.Cheerio<AnyNode> | null = null;

  wrapper.find(".mw-heading").each((_, elemento) => {
    if (encontrado) return;

    const heading = $(elemento).find("h1,h2,h3,h4,h5,h6").first();

    if (heading.attr("id") === secao.anchor) {
      encontrado = $(elemento);
    }
  });

  return encontrado;
}

/**
 * Extrai somente o conteúdo pertencente diretamente a uma seção.
 *
 * O conteúdo termina ao encontrar o próximo heading, independentemente
 * do nível. Assim, o HTML das subseções não é duplicado no HTML da seção pai.
 */
function extrairHtmlSecao(
  $: cheerio.CheerioAPI,
  heading: cheerio.Cheerio<AnyNode>,
): string {
  const blocos: string[] = [];

  heading.nextAll().each((_, elemento) => {
    const el = $(elemento);

    // Um novo heading encerra o conteúdo da seção atual.
    if (el.hasClass("mw-heading") || el.find(".mw-heading").length > 0) {
      return false;
    }

    const html = $.html(elemento);

    if (html) {
      blocos.push(html);
    }
  });

  return blocos.join("");
}

/**
 * Monta a lista plana de seções respeitando a ordem e os índices da API.
 *
 * A árvore é recebida para garantir que a estrutura hierárquica da API
 * seja utilizada como referência durante a montagem.
 */
function montarSecoes(
  $: cheerio.CheerioAPI,
  arvoreSecoes: ReturnType<typeof construirArvoreSecoes>,
  headingsMapeados: Map<string, SectionApi>,
): SecaoWiktionary[] {
  const wrapper = $(".mw-parser-output").first();

  if (!wrapper.length) return [];

  const secoes: SecaoWiktionary[] = [];

  function obterTitulo(no: SectionApi): string | null {
    const secaoApi = headingsMapeados.get(no.index);

    if (!secaoApi) return null;

    const heading = localizarHeading($, wrapper, secaoApi);

    if (!heading) return null;

    const elementoTitulo = heading.find("h1,h2,h3,h4,h5,h6").first().clone();

    elementoTitulo
      .find("style, link, script, noscript, .mw-editsection, sup.reference")
      .remove();

    return limparTexto(elementoTitulo.text());
  }

  function percorrerArvore(
    nos: ReturnType<typeof construirArvoreSecoes>,
  ): void {
    for (const no of nos) {
      const secaoApi = headingsMapeados.get(no.index);

      if (secaoApi) {
        const titulo = obterTitulo(no);

        if (titulo) {
          const heading = localizarHeading($, wrapper, secaoApi);

          if (heading) {
            const html = extrairHtmlSecao($, heading);

            secoes.push({
              titulo,
              nivel: Number(secaoApi.level),
              indice: secaoApi.index,
              ancora: secaoApi.anchor,
              html,
            });
          }
        }
      }

      percorrerArvore(no.children);
    }
  }

  // Localiza exclusivamente a raiz do idioma Português.
  const raizPortugues = arvoreSecoes.find(
    (no) => normalizar(obterTitulo(no) ?? "") === "portugues",
  );

  // Sem a raiz de Português, não retorna seções de outros idiomas.
  if (!raizPortugues) return [];

  // A raiz Português não é exibida; somente suas subseções.
  percorrerArvore(raizPortugues.children);

  return secoes;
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

  const wrapper = $(".mw-parser-output").first();

  if (!wrapper.length) {
    return criarResultadoVazio(
      tituloPagina,
      "Não foi possível localizar o conteúdo principal do verbete.",
      redirecionamento,
    );
  }

  // Remove elementos que não fazem parte do conteúdo do verbete.
  wrapper.find("#toc, .toc").remove();

  // 1. Reconstrói a hierarquia com os níveis fornecidos pela API.
  const arvoreSecoes = construirArvoreSecoes(sectionsApi);

  // 2. Associa os headings HTML aos índices da API.
  const headingsMapeados = mapearHeadings($, sectionsApi);

  // 3. Monta todas as seções, inclusive as que estão ocultas no banco.
  const secoesMontadas = montarSecoes($, arvoreSecoes, headingsMapeados);

  // 4. Consulta as seções ocultas somente depois da montagem completa.
  const secoesOcultas = await getHiddenSections();

  // 5. Filtra as seções ocultas e sanitiza o HTML das restantes.
  const secoes = secoesMontadas
    .filter((secao) => !secoesOcultas.has(normalizar(secao.titulo)))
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
