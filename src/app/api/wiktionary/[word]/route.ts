import { NextResponse } from "next/server";

import { extrairVerbetePT } from "@/app/lib/wiktionary/extractor";
import { getClientIp } from "@/app/lib/rate-limit/client-ip";
import { checkRateLimit } from "@/app/lib/rate-limit/rate-limit";

const RATE_LIMIT_MAX = 10;
const RATE_LIMIT_WINDOW_SECONDS = 60;

type RouteContext = {
  params: Promise<{
    word: string;
  }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const { word } = await context.params;
  const palavra = word.trim();

  if (!palavra) {
    return NextResponse.json(
      { erro: "Informe uma palavra para consulta." },
      { status: 400 },
    );
  }

  const ip = await getClientIp();

  const limite = await checkRateLimit({
    action: "wiktionary-api",
    scope: "ip",
    identifier: ip,
    max: RATE_LIMIT_MAX,
    windowSeconds: RATE_LIMIT_WINDOW_SECONDS,
  });

  if (!limite.allowed) {
    return NextResponse.json(
      {
        erro: "Limite de consultas excedido. Tente novamente mais tarde.",
        retryAfterSeconds: limite.retryAfterSeconds,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(limite.retryAfterSeconds),
        },
      },
    );
  }

  try {
    const resultado = await extrairVerbetePT(palavra);

    return NextResponse.json(resultado);
  } catch (error) {
    console.error("[wiktionary-api] erro ao extrair verbete:", error);

    return NextResponse.json(
      { erro: "Não foi possível consultar o verbete." },
      { status: 500 },
    );
  }
}
