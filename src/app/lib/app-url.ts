import "server-only";

/**
 * URL pública do app, sem barra final, para montar links enviados por e-mail.
 *
 * Em desenvolvimento, sem `NEXT_PUBLIC_APP_URL`, usa `localhost`. Em produção,
 * nunca usa `localhost`: sem a variável, cai no domínio padrão do projeto (o
 * mesmo usado nos metadados do site).
 */
export function getAppUrl(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "");
  if (configured) return configured;

  return process.env.NODE_ENV === "production"
    ? "https://wikistudy.vercel.app"
    : "http://localhost:3000";
}
