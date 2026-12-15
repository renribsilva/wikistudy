import "server-only";

import { sendEmail } from "./email-service";
import { createEmailLayout } from "./email-layout";

export async function sendPasswordResetEmail({
  to,
  resetUrl,
}: {
  to: string;
  resetUrl: string;
}): Promise<void> {
  const html = createEmailLayout({
    content: `
      <h1 style="
        margin: 0 0 16px;
        font-size: 21px;
        font-weight: 600;
        color: #232323;
      ">
        Redefinição de senha
      </h1>

      <p>
        Você solicitou a redefinição da sua senha no WikiStudy.
      </p>

      <p>
        Para continuar, utilize o botão abaixo:
      </p>

      <table
        role="presentation"
        cellspacing="0"
        cellpadding="0"
        border="0"
        style="margin: 28px 0;"
      >
        <tr>
          <td
            align="center"
            bgcolor="#3284eb"
            style="border-radius: 6px;"
          >
            <a
              href="${resetUrl}"
              style="
                display: inline-block;
                padding: 12px 22px;
                color: #ffffff;
                font-size: 14px;
                font-weight: 600;
                text-decoration: none;
              "
            >
              Redefinir senha
            </a>
          </td>
        </tr>
      </table>

      <p style="font-size: 13px; color: #777777;">
        O link é válido por 30 minutos.
      </p>

      <p style="font-size: 13px; color: #777777;">
        Se o botão não funcionar, copie e cole este endereço no navegador:
      </p>

      <p style="
        font-size: 12px;
        line-height: 1.5;
        word-break: break-all;
        color: #3284eb;
      ">
        ${resetUrl}
      </p>
    `,
  });

  const text = [
    "WikiStudy",
    "",
    "Redefinição de senha",
    "",
    "Você solicitou a redefinição da sua senha no WikiStudy.",
    "",
    `Para continuar, acesse: ${resetUrl}`,
    "",
    "O link é válido por 30 minutos.",
    "",
    "Se você não solicitou esta ação, ignore este e-mail.",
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
    content: `
      <h1 style="
        margin: 0 0 16px;
        font-size: 21px;
        font-weight: 600;
        color: #232323;
      ">
        Confirme seu e-mail
      </h1>

      <p>
        Confirme que este endereço de e-mail pertence a você
        para concluir seu cadastro no WikiStudy.
      </p>

      <p>
        Clique no botão abaixo para confirmar:
      </p>

      <table
        role="presentation"
        cellspacing="0"
        cellpadding="0"
        border="0"
        style="margin: 28px 0;"
      >
        <tr>
          <td
            align="center"
            bgcolor="#3284eb"
            style="border-radius: 6px;"
          >
            <a
              href="${verifyUrl}"
              style="
                display: inline-block;
                padding: 12px 22px;
                color: #ffffff;
                font-size: 14px;
                font-weight: 600;
                text-decoration: none;
              "
            >
              Confirmar e-mail
            </a>
          </td>
        </tr>
      </table>

      <p style="font-size: 13px; color: #777777;">
        O link é válido por 24 horas.
      </p>

      <p style="font-size: 13px; color: #777777;">
        Se o botão não funcionar, copie e cole este endereço no navegador:
      </p>

      <p style="
        font-size: 12px;
        line-height: 1.5;
        word-break: break-all;
        color: #3284eb;
      ">
        ${verifyUrl}
      </p>
    `,
  });

  const text = [
    "WikiStudy",
    "",
    "Confirme seu e-mail",
    "",
    "Confirme que este endereço de e-mail pertence a você para concluir seu cadastro no WikiStudy.",
    "",
    `Para confirmar, acesse: ${verifyUrl}`,
    "",
    "O link é válido por 24 horas.",
    "",
    "Se você não criou uma conta no WikiStudy, ignore este e-mail.",
  ].join("\n");

  await sendEmail({
    to,
    subject: "Confirme seu e-mail no WikiStudy",
    html,
    text,
  });
}
