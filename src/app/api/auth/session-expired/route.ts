import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/app/lib/databases/mediawiki-database/db";
import { users } from "@/app/lib/databases/mediawiki-database/schema";
import { decrypt, SESSION_COOKIE_NAME } from "@/app/lib/session/session-cryto";

/**
 * Apaga o cookie de uma sessão revogada e redireciona para `/login`.
 *
 * O DAL redireciona para cá quando o JWT é válido mas a `session_version`
 * no banco mudou (ou o usuário não existe mais). Server Components não
 * podem apagar cookies, por isso a limpeza acontece neste Route Handler.
 *
 * @remarks
 * A rota confere de novo a sessão antes de apagar o cookie: uma sessão
 * ainda válida é mandada para `/dashboard` sem ser apagada. Assim, um link
 * externo para esta URL não consegue deslogar ninguém.
 */
export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const session = await decrypt(req.cookies.get(SESSION_COOKIE_NAME)?.value);

  if (session) {
    const [row] = await db
      .select({ sessionVersion: users.sessionVersion })
      .from(users)
      .where(eq(users.id, session.userId))
      .limit(1);

    if (row && row.sessionVersion === session.sv) {
      return NextResponse.redirect(new URL("/dashboard", origin));
    }
  }

  const res = NextResponse.redirect(new URL("/login", origin));
  res.cookies.delete(SESSION_COOKIE_NAME);
  return res;
}
