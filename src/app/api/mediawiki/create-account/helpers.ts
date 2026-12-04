import { NextRequest, NextResponse } from "next/server";

const ALLOWED_ORIGINS = new Set(
  [process.env.MEDIAWIKI_URL]
    .filter((v): v is string => Boolean(v && v.trim()))
    .map((url) => new URL(url.trim()).origin),
);

export function validateRequestOrigin(req: NextRequest): NextResponse | null {
  const origin = req.headers.get("origin");

  // Requisições server-to-server ou sem header Origin podem não enviá-lo;
  // se vier preenchido, deve estar na lista de origens permitidas.
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return NextResponse.json(
      { ok: false, error: "Origem da requisição não permitida." },
      { status: 403 },
    );
  }

  return null;
}
