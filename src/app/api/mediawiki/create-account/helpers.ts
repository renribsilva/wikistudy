import { NextRequest, NextResponse } from "next/server";

function getAllowedOrigins(): Set<string> {
  const configuredOrigins = process.env.WIKISTUDY_ORIGINS;

  if (!configuredOrigins?.trim()) {
    throw new Error("WIKISTUDY_ORIGINS não está configurada.");
  }

  return new Set(
    configuredOrigins
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean)
      .map((value) => {
        const url = new URL(value);

        if (
          !["http:", "https:"].includes(url.protocol) ||
          url.origin !== value
        ) {
          throw new Error(`Origem inválida em WIKISTUDY_ORIGINS: ${value}`);
        }

        return url.origin;
      }),
  );
}

const ALLOWED_ORIGINS = getAllowedOrigins();

export function validateRequestOrigin(req: NextRequest): NextResponse | null {
  const origin = req.headers.get("origin");

  if (!origin || !ALLOWED_ORIGINS.has(origin)) {
    return NextResponse.json(
      {
        ok: false,
        error: "Origem da requisição não permitida.",
      },
      { status: 403 },
    );
  }

  return null;
}
