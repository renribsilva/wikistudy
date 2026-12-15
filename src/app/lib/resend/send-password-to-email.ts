import "server-only";

const EMAIL_SERVICE_URL = process.env.EMAIL_SERVICE_URL?.trim();
const EMAIL_SERVICE_API_KEY = process.env.EMAIL_SERVICE_API_KEY?.trim();

function createEmailTemplate({ content }: { content: string }): string {
  return `
    <!DOCTYPE html>
    <html lang="pt-BR">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta name="color-scheme" content="light" />
        <meta name="supported-color-schemes" content="light" />
        <title>WikiStudy</title>
      </head>

      <body style="
        margin: 0;
        padding: 32px 16px;
        background-color: #fbfbfb;
        font-family: Arial, Helvetica, sans-serif;
        color: #232323;
      ">
        <table
          role="presentation"
          width="100%"
          cellspacing="0"
          cellpadding="0"
          border="0"
        >
          <tr>
            <td align="center">
              <table
                role="presentation"
                width="100%"
                cellspacing="0"
                cellpadding="0"
                border="0"
                style="
                  max-width: 480px;
                  background-color: #ffffff;
                  border: 1px solid #e5e5e5;
                  border-radius: 10px;
                  overflow: hidden;
                "
              >
                <tr>
                  <td style="
                    padding: 20px 28px;
                    border-bottom: 1px solid #e5e5e5;
                  ">
                    <span style="
                      font-size: 24px;
                      font-weight: 600;
                      letter-spacing: -0.7px;
                      color: #555555;
                    ">
                      WikiStudy
                    </span>
                  </td>
                </tr>

                <tr>
                  <td style="
                    padding: 32px 28px;
                    font-size: 15px;
                    line-height: 1.6;
                    color: #444444;
                  ">
                    ${content}
                  </td>
                </tr>

                <tr>
                  <td style="
                    padding: 16px 28px;
                    border-top: 1px solid #e5e5e5;
                    font-size: 12px;
                    line-height: 1.5;
                    color: #888888;
                  ">
                    Esta mensagem foi enviada automaticamente pelo WikiStudy.
                    <br />
                    Se você não solicitou esta ação, pode ignorá-la.
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
  `;
}

async function sendEmail({
  to,
  subject,
  html,
  text,
}: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<void> {
  if (!EMAIL_SERVICE_URL) {
    throw new Error("EMAIL_SERVICE_URL não configurada.");
  }

  if (!EMAIL_SERVICE_API_KEY) {
    throw new Error("EMAIL_SERVICE_API_KEY não configurada.");
  }

  const response = await fetch(
    `${EMAIL_SERVICE_URL.replace(/\/+$/, "")}/v1/emails`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": EMAIL_SERVICE_API_KEY,
      },
      body: JSON.stringify({
        to: [to],
        subject,
        html,
        text,
      }),
      cache: "no-store",
    },
  );

  if (!response.ok) {
    throw new Error(
      `Falha ao enviar e-mail via Emailservice: HTTP ${response.status}.`,
    );
  }

  const result: { ok?: boolean } = await response.json();

  if (!result.ok) {
    throw new Error("O Emailservice não confirmou o envio.");
  }
}

export async function sendPasswordResetEmail({
  to,
  resetUrl,
}: {
  to: string;
  resetUrl: string;
}): Promise<void> {
  await sendEmail({
    to,
    subject: "Redefinição de senha",
    html: createEmailTemplate({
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
    }),
    text: [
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
    ].join("\n"),
  });
}

export async function sendEmailVerificationEmail({
  to,
  verifyUrl,
}: {
  to: string;
  verifyUrl: string;
}): Promise<void> {
  await sendEmail({
    to,
    subject: "Confirme seu e-mail no WikiStudy",
    html: createEmailTemplate({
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
    }),
    text: [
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
    ].join("\n"),
  });
}
