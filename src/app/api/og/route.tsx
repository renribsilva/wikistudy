import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import {
  DEFAULT_OG_THEME,
  OG_HEIGHT,
  OG_WIDTH,
  OgCard,
  isOgThemeName,
} from "./og-card";

/**
 * Usa a fonte padrão do `ImageResponse`: nenhuma requisição externa nem
 * arquivo de fonte, então a geração é rápida mesmo em partida fria.
 */
export async function GET(req: NextRequest) {
  const requested = req.nextUrl.searchParams.get("theme");
  const themeName = isOgThemeName(requested) ? requested : DEFAULT_OG_THEME;

  try {
    const image = new ImageResponse(<OgCard themeName={themeName} />, {
      width: OG_WIDTH,
      height: OG_HEIGHT,
    });

    // Resposta com `Content-Length` (sem transferência em pedaços): alguns
    // rastreadores, como o do Twitter/X, falham com imagens em streaming.
    const png = await image.arrayBuffer();

    return new Response(png, {
      headers: {
        "Content-Type": "image/png",
        "Content-Length": String(png.byteLength),
        "Cache-Control":
          "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
      },
    });
  } catch (error: unknown) {
    console.error("[og] falha ao gerar a imagem", error);
    return new Response("Falha ao gerar a imagem.", { status: 500 });
  }
}
