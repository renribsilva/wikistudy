import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import {
  DEFAULT_OG_THEME,
  OG_HEIGHT,
  OG_TEXT,
  OG_WIDTH,
  OgCard,
  isOgThemeName,
} from "./og-card";

const FONT_FAMILY = "Plus Jakarta Sans";
const FONT_WEIGHTS = [300, 700] as const;

/** Glifos usados no cartão (carrega apenas o necessário do Google Fonts). */
const FONT_GLYPHS = Array.from(
  new Set(Object.values(OG_TEXT).join("") + "ÁÉÍÓÚÂÊÔÃÕÇáéíóúâêôãõç"),
).join("");

/** Baixa um peso da fonte (TTF) do Google Fonts; devolve `null` se falhar. */
async function loadFont(weight: number): Promise<ArrayBuffer | null> {
  try {
    const cssUrl =
      `https://fonts.googleapis.com/css2?family=${FONT_FAMILY.replace(/ /g, "+")}` +
      `:wght@${weight}&text=${encodeURIComponent(FONT_GLYPHS)}`;
    const css = await (await fetch(cssUrl)).text();
    const match = css.match(
      /src: url\((.+?)\) format\('(opentype|truetype)'\)/,
    );
    if (!match) return null;
    const res = await fetch(match[1]);
    return res.ok ? await res.arrayBuffer() : null;
  } catch {
    return null;
  }
}

let fontsPromise: Promise<
  { name: string; data: ArrayBuffer; weight: 300 | 700; style: "normal" }[]
> | null = null;

function getFonts() {
  fontsPromise ??= Promise.all(
    FONT_WEIGHTS.map(async (weight) => {
      const data = await loadFont(weight);
      return data
        ? { name: FONT_FAMILY, data, weight, style: "normal" as const }
        : null;
    }),
  ).then((fonts) => fonts.filter((font) => font !== null));
  return fontsPromise;
}

export async function GET(req: NextRequest) {
  const requested = req.nextUrl.searchParams.get("theme");
  const themeName = isOgThemeName(requested) ? requested : DEFAULT_OG_THEME;

  try {
    const fonts = await getFonts();

    return new ImageResponse(<OgCard themeName={themeName} />, {
      width: OG_WIDTH,
      height: OG_HEIGHT,
      fonts,
      headers: {
        "Cache-Control":
          "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
      },
    });
  } catch (error: unknown) {
    console.error("[og] falha ao gerar a imagem", error);
    return new Response("Falha ao gerar a imagem.", { status: 500 });
  }
}
