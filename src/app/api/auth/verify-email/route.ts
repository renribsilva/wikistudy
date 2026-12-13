import { and, eq, gt, isNull } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/app/lib/database/db";
import { emailVerificationTokens, users } from "@/app/lib/database/schema";
import { hashVerificationToken } from "@/app/lib/auth/email-verification";

/**
 * Confirma o e-mail a partir do link enviado no cadastro.
 *
 * Marca o token como usado de forma atômica (só uma requisição consegue
 * consumi-lo) e grava `email_verified_at` se ainda estiver vazio.
 * Redireciona para a página de colaborador com `?email=ok` ou
 * `?email=invalido`.
 */
export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const rawToken = req.nextUrl.searchParams.get("token")?.trim();
  const target = new URL("/dashboard/settings/mediawiki", origin);

  if (!rawToken) {
    target.searchParams.set("email", "invalido");
    return NextResponse.redirect(target);
  }

  const tokenHash = hashVerificationToken(rawToken);
  const now = new Date();

  try {
    const [consumed] = await db
      .update(emailVerificationTokens)
      .set({ usedAt: now })
      .where(
        and(
          eq(emailVerificationTokens.tokenHash, tokenHash),
          isNull(emailVerificationTokens.usedAt),
          gt(emailVerificationTokens.expiresAt, now),
        ),
      )
      .returning({ userId: emailVerificationTokens.userId });

    if (!consumed) {
      target.searchParams.set("email", "invalido");
      return NextResponse.redirect(target);
    }

    await db
      .update(users)
      .set({ emailVerifiedAt: now })
      .where(and(eq(users.id, consumed.userId), isNull(users.emailVerifiedAt)));

    target.searchParams.set("email", "ok");
    return NextResponse.redirect(target);
  } catch (err) {
    console.error("[GET /api/auth/verify-email]", err);
    target.searchParams.set("email", "invalido");
    return NextResponse.redirect(target);
  }
}
