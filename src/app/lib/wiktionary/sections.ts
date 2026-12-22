import * as cheerio from "cheerio";
import type { Element } from "domhandler";

import type { SectionApi, SecaoWiktionary } from "./types";

import { SELETORES_RUIDO_HTML, normalizar, limparTexto } from "./text";

function lerTitulo(
  $: cheerio.CheerioAPI,
  elemento: Element,
): { nivel: number; titulo: string } | null {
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
  };
}

function obterSecaoApi(
  titulo: string,
  secoesApi: SectionApi[],
  utilizadas: Set<string>,
): SectionApi | undefined {
  const tituloNormalizado = normalizar(titulo);

  const encontrada = secoesApi.find((secao) => {
    if (utilizadas.has(secao.index)) return false;

    const linha = cheerio.load(secao.line).text();

    return normalizar(limparTexto(linha)) === tituloNormalizado;
  });

  if (encontrada) {
    utilizadas.add(encontrada.index);
  }

  return encontrada;
}

export function montarSecoes(
  $: cheerio.CheerioAPI,
  secoesApi: SectionApi[],
): SecaoWiktionary[] {
  const wrapper = $(".mw-parser-output").first();

  if (!wrapper.length) return [];

  wrapper.find("#toc, .toc").remove();

  const secoes: SecaoWiktionary[] = [];
  const utilizadas = new Set<string>();

  let secaoAtual: SecaoWiktionary | null = null;
  let portuguesEncontrado = false;
  let nivelPortugues = 0;

  wrapper.children().each((_, elemento) => {
    const titulo = lerTitulo($, elemento);

    if (titulo) {
      const secaoApi = obterSecaoApi(titulo.titulo, secoesApi, utilizadas);

      if (titulo.titulo.toLowerCase() === "português") {
        portuguesEncontrado = true;
        nivelPortugues = titulo.nivel;
        secaoAtual = null;
        return;
      }

      if (portuguesEncontrado && titulo.nivel <= nivelPortugues) {
        portuguesEncontrado = false;
      }

      if (!portuguesEncontrado) {
        secaoAtual = null;
        return;
      }

      secaoAtual = {
        titulo: titulo.titulo,
        nivel: titulo.nivel,
        indice: secaoApi?.index ?? "",
        ancora: secaoApi?.anchor ?? "",
        html: "",
      };

      secoes.push(secaoAtual);
      return;
    }

    if (portuguesEncontrado && secaoAtual) {
      secaoAtual.html += $.html(elemento) ?? "";
    }
  });

  return secoes;
}
