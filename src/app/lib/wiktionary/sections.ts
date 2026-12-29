import * as cheerio from "cheerio";
import type { Element } from "domhandler";

import type { SectionApi } from "./types";

import { SELETORES_RUIDO_HTML, limparTexto } from "./text";

/**
 * Identifica um heading e recupera seu identificador HTML.
 */
function lerTitulo(
  $: cheerio.CheerioAPI,
  elemento: Element,
): {
  nivel: number;
  titulo: string;
  ancora: string;
} | null {
  const el = $(elemento);

  let heading = el;

  if (el.hasClass("mw-heading")) {
    heading = el.find("h1,h2,h3,h4,h5,h6").first();
  }

  const tag = heading.prop("tagName")?.toLowerCase() ?? "";

  if (!/^h[1-6]$/.test(tag)) return null;

  const clone = heading.clone();
  clone.find(SELETORES_RUIDO_HTML).remove();

  return {
    nivel: Number(tag.slice(1)),
    titulo: limparTexto(clone.text()),
    ancora: heading.attr("id") ?? "",
  };
}

/**
 * Associa o heading HTML à seção correspondente retornada pela API.
 */
function obterSecaoApi(
  ancora: string,
  secoesApi: SectionApi[],
  utilizadas: Set<string>,
): SectionApi | undefined {
  if (!ancora) return undefined;

  const encontrada = secoesApi.find(
    (secao) => !utilizadas.has(secao.index) && secao.anchor === ancora,
  );

  if (encontrada) {
    utilizadas.add(encontrada.index);
  }

  return encontrada;
}

export interface SecaoArvore extends SectionApi {
  children: SecaoArvore[];
}

/**
 * Reconstrói a hierarquia das seções usando os níveis fornecidos pela API.
 */
export function construirArvoreSecoes(secoesApi: SectionApi[]): SecaoArvore[] {
  const raiz: SecaoArvore[] = [];
  const pilha: SecaoArvore[] = [];

  for (const secao of secoesApi) {
    const nivel = Number(secao.level);

    const no: SecaoArvore = {
      ...secao,
      children: [],
    };

    while (pilha.length > 0 && Number(pilha[pilha.length - 1].level) >= nivel) {
      pilha.pop();
    }

    if (pilha.length === 0) {
      raiz.push(no);
    } else {
      pilha[pilha.length - 1].children.push(no);
    }

    pilha.push(no);
  }

  return raiz;
}

/**
 * Localiza os headings HTML e associa cada um à seção da API.
 *
 * Percorre toda a estrutura do HTML, independentemente de a seção
 * estar cadastrada como visível ou oculta no banco.
 */
export function mapearHeadings(
  $: cheerio.CheerioAPI,
  secoesApi: SectionApi[],
): Map<string, SectionApi> {
  const wrapper = $(".mw-parser-output").first();

  const mapeamento = new Map<string, SectionApi>();
  const utilizadas = new Set<string>();

  if (!wrapper.length) return mapeamento;

  wrapper.find("#toc, .toc").remove();

  wrapper.find(".mw-heading").each((_, elemento) => {
    const titulo = lerTitulo($, elemento);

    if (!titulo) return;

    const secaoApi = obterSecaoApi(titulo.ancora, secoesApi, utilizadas);

    if (secaoApi) {
      mapeamento.set(secaoApi.index, secaoApi);
    }
  });

  return mapeamento;
}
