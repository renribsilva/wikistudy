import { NextRequest, NextResponse } from "next/server";

/**
 * Link antigo de confirmação de e-mail (e-mails enviados antes da página
 * `/verify-email`). Não consome o token: só encaminha para a página, onde o
 * clique no botão confirma. Assim, verificadores de links não gastam o token.
 */
export function GET(req: NextRequest) {
  const target = new URL("/verify-email", req.nextUrl.origin);
  const token = req.nextUrl.searchParams.get("token")?.trim();

  if (token) target.searchParams.set("token", token);

  return NextResponse.redirect(target);
}
