import "server-only";

import { sendEmail } from "./email-service";
import { createEmailLayout } from "./email-layout";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export async function sendPasswordResetEmail({
  to,
  resetUrl,
}: {
  to: string;
  resetUrl: string;
}): Promise<void> {
  const html = createEmailLayout({
    origin: new URL(resetUrl).origin,
    content: `
      <p>Oi, ${escapeHtml(to)}.</p>

      <p>
        Você solicitou a redefinição da sua senha no WikiStudy.
      </p>

      <p>
        Para continuar, acesse o endereço abaixo:
      </p>

      <p style="overflow-wrap: anywhere;">
        <a
          href="${escapeHtml(resetUrl)}"
          style="color: #3284eb;"
        >${escapeHtml(resetUrl)}</a>
      </p>

      <p>
        Este link é válido por 30 minutos.
      </p>

      <p>
        Se você não solicitou esta alteração, ignore esta mensagem.
      </p>
    `,
  });

  const origin = new URL(resetUrl).origin;

  const text = [
    `Oi, ${to}.`,
    "",
    "Você solicitou a redefinição da sua senha no WikiStudy.",
    "",
    "Para continuar, acesse o endereço abaixo:",
    resetUrl,
    "",
    "Este link é válido por 30 minutos.",
    "",
    "Se você não solicitou esta alteração, ignore esta mensagem.",
    "",
    "Termos de Uso: " + origin + "/tos",
    "Privacidade: " + origin + "/privicy",
    "Cookies: " + origin + "/cookies",
  ].join("\n");

  await sendEmail({
    to,
    subject: "Redefinição de senha",
    html,
    text,
  });
}

export async function sendEmailVerificationEmail({
  to,
  verifyUrl,
}: {
  to: string;
  verifyUrl: string;
}): Promise<void> {
  const html = createEmailLayout({
    origin: new URL(verifyUrl).origin,
    content: `
      <p>Oi, ${escapeHtml(to)}.</p>

      <p>
        Você solicitou a criação de uma conta no WikiStudy.
      </p>

      <p>
        Para confirmar seu endereço de e-mail, acesse o endereço abaixo:
      </p>

      <p style="overflow-wrap: anywhere;">
        <a
          href="${escapeHtml(verifyUrl)}"
          style="color: #3284eb;"
        >${escapeHtml(verifyUrl)}</a>
      </p>

      <p>
        Este link é válido por 24 horas.
      </p>

      <p>
        Se você não criou uma conta no WikiStudy, ignore esta mensagem.
      </p>
    `,
  });

  const origin = new URL(verifyUrl).origin;

  const text = [
    `Oi, ${to}.`,
    "",
    "Você solicitou a criação de uma conta no WikiStudy.",
    "",
    "Para confirmar seu endereço de e-mail, acesse o endereço abaixo:",
    verifyUrl,
    "",
    "Este link é válido por 24 horas.",
    "",
    "Se você não criou uma conta no WikiStudy, ignore esta mensagem.",
    "",
    "Termos de Uso: " + origin + "/tos",
    "Privacidade: " + origin + "/privicy",
    "Cookies: " + origin + "/cookies",
  ].join("\n");

  await sendEmail({
    to,
    subject: "Confirme seu e-mail no WikiStudy",
    html,
    text,
  });
}
