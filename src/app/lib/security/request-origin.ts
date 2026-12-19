import { NextRequest, NextResponse } from "next/server";

function getAllowedOrigins(): Set<string> {
  const configuredOrigins = process.env.WIKISTUDY_ORIGINS;

  if (!configuredOrigins?.trim()) {
    throw new Error("WIKISTUDY_ORIGINS não está configurada.");
  }

  const parsedOrigins = configuredOrigins
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)
    .map((value) => {
      const url = new URL(value);

      if (!["http:", "https:"].includes(url.protocol) || url.origin !== value) {
        throw new Error(`Origem inválida em WIKISTUDY_ORIGINS: ${value}`);
      }

      return url.origin;
    });

  if (parsedOrigins.length === 0) {
    throw new Error("WIKISTUDY_ORIGINS não contém origens válidas.");
  }

  return new Set(parsedOrigins);
}

export function validateRequestOrigin(req: NextRequest): NextResponse | null {
  let allowedOrigins: Set<string>;

  try {
    allowedOrigins = getAllowedOrigins();
  } catch (err) {
    console.error("[validateRequestOrigin] Configuração inválida:", err);

    return NextResponse.json(
      {
        ok: false,
        code: "SERVER_MISCONFIGURED",
        error: "Servidor mal configurado. Tente novamente mais tarde.",
      },
      { status: 500 },
    );
  }

  const origin = req.headers.get("origin");

  if (!origin || !allowedOrigins.has(origin)) {
    return NextResponse.json(
      {
        ok: false,
        code: "ORIGIN_NOT_ALLOWED",
        error: "Origem da requisição não permitida.",
      },
      { status: 403 },
    );
  }

  return null;
}
