import "server-only";

const EMAIL_SERVICE_URL = process.env.EMAIL_SERVICE_URL?.trim();
const EMAIL_SERVICE_API_KEY = process.env.EMAIL_SERVICE_API_KEY?.trim();

interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export async function sendEmail({
  to,
  subject,
  html,
  text,
}: SendEmailInput): Promise<void> {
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
