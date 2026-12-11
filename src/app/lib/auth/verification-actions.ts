"use server";

import { getUser } from "@/app/lib/authorization/dal";
import { issueEmailVerification } from "./email-verification";

/**
 * Server Action do botão "Reenviar e-mail de confirmação".
 */
export async function resendVerificationEmail(): Promise<{
  ok: boolean;
  message: string;
}> {
  const user = await getUser();

  if (user.emailVerified) {
    return { ok: true, message: "Seu e-mail já está confirmado." };
  }

  try {
    const result = await issueEmailVerification(user.id);

    if (result.ok) {
      return {
        ok: true,
        message: "Enviamos um novo link de confirmação para o seu e-mail.",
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
