"use server";

import { and, eq, gt, isNull } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getUser } from "@/app/lib/authorization/dal";
import { db } from "@/app/lib/databases/wikistudy-database/db";
import {
  emailVerificationTokens,
  users,
} from "@/app/lib/databases/wikistudy-database/schema";
import {
  hashVerificationToken,
  issueEmailVerification,
} from "./email-verification";
import { checkRateLimit, formatRetryAfter } from "../rate-limit/rate-limit";
import { getClientIp } from "../rate-limit/client-ip";

/**
 * Server Action do botão "Enviar e-mail de confirmação".
 */
export async function resendVerificationEmail(): Promise<{
  ok: boolean;
  message: string;
}> {
  const user = await getUser();

  if (user.emailVerified) {
    return { ok: true, message: "Seu e-mail já está confirmado." };
  }

  // Limite por hora, além do intervalo mínimo de 1 minuto entre envios.
  const ip = await getClientIp();
  const [userLimit, ipLimit] = await Promise.all([
    checkRateLimit({
      action: "resend-verification",
      scope: "user",
      identifier: user.id,
      max: 5,
      windowSeconds: 60 * 60,
    }),
    checkRateLimit({
      action: "resend-verification",
      scope: "ip",
      identifier: ip,
      max: 10,
      windowSeconds: 60 * 60,
    }),
  ]);

  if (!userLimit.allowed || !ipLimit.allowed) {
    const wait = Math.max(
      userLimit.allowed ? 0 : userLimit.retryAfterSeconds,
      ipLimit.allowed ? 0 : ipLimit.retryAfterSeconds,
    );
    return {
      ok: false,
      message: `Muitos pedidos de e-mail. Tente novamente em ${formatRetryAfter(wait)}.`,
    };
  }

  try {
    const result = await issueEmailVerification(user.id);

    if (result.ok) {
      return {
        ok: true,
        message: "Enviamos o link de confirmação para o seu e-mail.",
      };
    }

    if (result.reason === "cooldown") {
      return {
        ok: false,
        message: "Aguarde um minuto antes de pedir um novo e-mail.",
      };
    }

    if (result.reason === "already_verified") {
      return { ok: true, message: "Seu e-mail já está confirmado." };
    }

    return { ok: false, message: "Não foi possível enviar o e-mail." };
  } catch (err) {
    console.error("[resendVerificationEmail]", err);
    return { ok: false, message: "Não foi possível enviar o e-mail." };
  }
}

/**
 * Server Action do botão da página `/verify-email`.
 *
 * Marca o token como usado de forma atômica (só uma requisição consegue
 * consumi-lo) e grava `email_verified_at` se ainda estiver vazio. Depois
 * redireciona para a página de colaborador com `?email=ok` ou
 * `?email=invalido`.
 */
export async function confirmEmailVerification(
  formData: FormData,
): Promise<void> {
  const rawToken = formData.get("token");
  let ok = false;

  if (typeof rawToken === "string" && rawToken.trim()) {
    const now = new Date();

    try {
      const [consumed] = await db
        .update(emailVerificationTokens)
        .set({ usedAt: now })
        .where(
          and(
            eq(
              emailVerificationTokens.tokenHash,
              hashVerificationToken(rawToken.trim()),
            ),
            isNull(emailVerificationTokens.usedAt),
            gt(emailVerificationTokens.expiresAt, now),
          ),
        )
        .returning({ userId: emailVerificationTokens.userId });

      if (consumed) {
        await db
          .update(users)
          .set({ emailVerifiedAt: now })
          .where(
            and(eq(users.id, consumed.userId), isNull(users.emailVerifiedAt)),
          );
        ok = true;
      }
    } catch (err) {
      console.error("[confirmEmailVerification]", err);
    }
  }

  redirect(`/dashboard/settings/mediawiki?email=${ok ? "ok" : "invalido"}`);
}
