import { createEmailLayout } from "./email-layout";
import { sendEmail } from "./email-service";

export async function sendPasswordResetEmail({
  to,
}: {
  to: string;
}): Promise<void> {
  const content = `
    <h1>Redefinição de senha</h1>

    <p>
      Você solicitou a redefinição da sua senha no WikiStudy.
    </p>

    <p>
      Estamos realizando um teste de entrega de e-mail.
    </p>

    <p>
      Se você não solicitou esta ação, ignore este e-mail.
    </p>
  `;

  const html = createEmailLayout({ content });

  const text = [
    "WikiStudy",
    "",
    "Redefinição de senha",
    "",
    "Você solicitou a redefinição da sua senha no WikiStudy.",
    "",
    "Estamos realizando um teste de entrega de e-mail.",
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
