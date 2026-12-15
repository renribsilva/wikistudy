import "server-only";

const EMAIL_SERVICE_URL = process.env.EMAIL_SERVICE_URL?.trim();
const EMAIL_SERVICE_API_KEY = process.env.EMAIL_SERVICE_API_KEY?.trim();

async function sendEmail({
  to,
  subject,
  html,
}: {
  to: string;
  subject: string;
  html: string;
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
    html: `
      <p>Você solicitou a redefinição da sua senha.</p>
      <p><a href="${resetUrl}">Clique aqui para redefinir sua senha</a> (válido por 30 minutos).</p>
      <p>Se você não fez esta solicitação, ignore este e-mail.</p>
    `,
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
    html: `
      <p>Confirme que este e-mail é seu para concluir o cadastro no WikiStudy.</p>
      <p><a href="${verifyUrl}">Clique aqui para confirmar seu e-mail</a> (válido por 24 horas).</p>
      <p>Se você não criou uma conta no WikiStudy, ignore este e-mail.</p>
    `,
  });
}
