import "server-only";

import { sendEmail } from "./email-service";
import {
  AccentColor,
  createEmailLayout,
  getRandomAccentColor,
} from "./email-layout";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function createActionButton(
  url: string,
  label: string,
  color: AccentColor,
): string {
  return `
    <table
      role="presentation"
      cellspacing="0"
      cellpadding="0"
      border="0"
      style="margin: 24px 0;"
    >
      <tr>
        <td
          align="center"
          bgcolor="${color.background}"
          style="border-radius: 6px;"
        >
          <a
            href="${escapeHtml(url)}"
            style="
              display: inline-block;
              padding: 12px 24px;
              color: ${color.foreground};
              font-size: 14px;
              font-weight: 600;
              text-decoration: none;
              border-radius: 6px;
            "
          >${label}</a>
        </td>
      </tr>
    </table>
  `;
}

function createTextLink(url: string): string {
  return `
    <p style="overflow-wrap: anywhere;">
      <a href="${escapeHtml(url)}" style="color: #3284eb;">
        ${escapeHtml(url)}
      </a>
    </p>
  `;
}

export async function sendPasswordResetEmail({
  to,
  resetUrl,
}: {
  to: string;
  resetUrl: string;
}): Promise<void> {
  const origin = new URL(resetUrl).origin;
  const accentColor = getRandomAccentColor();

  const html = createEmailLayout({
    origin,
    accentColor,
    content: `
      <p>Oi, ${escapeHtml(to)}.</p>

      <p>
        Você solicitou a redefinição da sua senha no WikiStudy.
      </p>

      <p>
        Para continuar, clique no botão abaixo:
      </p>

      ${createActionButton(resetUrl, "Redefinir senha", accentColor)}

      <p>
        Se preferir, acesse o endereço diretamente:
      </p>

      ${createTextLink(resetUrl)}

      <p>
        Este link é válido por 30 minutos.
      </p>

      <p>
        Se você não solicitou esta alteração, ignore esta mensagem.
      </p>
    `,
  });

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
    `Termos de Uso: ${origin}/tos`,
    `Privacidade: ${origin}/privicy`,
    `Cookies: ${origin}/cookies`,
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
  const origin = new URL(verifyUrl).origin;
  const accentColor = getRandomAccentColor();

  const html = createEmailLayout({
    origin,
    accentColor,
    content: `
      <p>Oi, ${escapeHtml(to)}.</p>

      <p>
        Você solicitou a verificação de uma conta no WikiStudy.
      </p>

      <p>
        Para confirmar seu endereço de e-mail, clique no botão abaixo:
      </p>

      ${createActionButton(verifyUrl, "Confirmar e-mail", accentColor)}

      <p>
        Se preferir, acesse o endereço diretamente:
      </p>

      ${createTextLink(verifyUrl)}

      <p>
        Este link é válido por 24 horas.
      </p>

      <p>
        Se você não criou uma conta no WikiStudy, ignore esta mensagem.
      </p>
    `,
  });

  const text = [
    `Oi, ${to}.`,
    "",
    "Você solicitou a verificação de uma conta no WikiStudy.",
    "",
    "Para confirmar seu endereço de e-mail, acesse o endereço abaixo:",
    verifyUrl,
    "",
    "Este link é válido por 24 horas.",
    "",
    "Se você não criou uma conta no WikiStudy, ignore esta mensagem.",
    "",
    `Termos de Uso: ${origin}/tos`,
    `Privacidade: ${origin}/privicy`,
    `Cookies: ${origin}/cookies`,
  ].join("\n");

  await sendEmail({
    to,
    subject: "Confirme seu e-mail no WikiStudy",
    html,
    text,
  });
}
