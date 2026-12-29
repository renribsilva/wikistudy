import * as cheerio from "cheerio";
import type { AnyNode } from "domhandler";

export type El = cheerio.Cheerio<AnyNode>;

export const SELETORES_RUIDO_HTML =
  "style, link, script, noscript, .mw-editsection, sup.reference, .mw-empty-elt";

export function limparTexto(txt: string): string {
  return txt.replace(/\s+/g, " ").trim();
}

export function normalizar(txt: string): string {
  return limparTexto(txt).toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
}

export function extrairTextoLimpo(el: El): string {
  const clone = el.clone();

  clone.find(SELETORES_RUIDO_HTML).remove();

  return limparTexto(clone.text());
}

export function sanitizarHtml(html: string): string {
  const $ = cheerio.load(html, null, false);

  $(SELETORES_RUIDO_HTML).remove();

  $("*").each((_, elemento) => {
    if (!("attribs" in elemento)) return;

    const el = $(elemento);

    for (const [nome, valor] of Object.entries(elemento.attribs)) {
      const atributo = nome.toLowerCase();

      if (
        atributo.startsWith("on") ||
        atributo === "style" ||
        atributo === "srcdoc"
      ) {
        el.removeAttr(nome);
        continue;
      }

      if (
        atributo === "href" ||
        atributo === "src" ||
        atributo === "xlink:href"
      ) {
        const url = String(valor).trim().toLowerCase();

        if (
          url.startsWith("javascript:") ||
          url.startsWith("vbscript:") ||
          url.startsWith("data:")
        ) {
          el.removeAttr(nome);
        }
      }
    }
  });

  return $.root().html() ?? "";
}
