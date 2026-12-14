import type { NextConfig } from "next";

/**
 * Cabeçalhos de segurança aplicados a todas as respostas.
 *
 * - `Strict-Transport-Security`: o navegador só acessa o site por HTTPS.
 *   Sem `includeSubDomains` e sem `preload` de propósito: ligue-os só depois
 *   de ter certeza de que todo subdomínio do domínio atende HTTPS.
 * - `X-Content-Type-Options`: impede o navegador de "adivinhar" o tipo do
 *   arquivo.
 * - `X-Frame-Options` e `frame-ancestors`: impedem que o site seja aberto
 *   dentro de um `<iframe>` de outro site (clickjacking).
 * - `Referrer-Policy`: em navegação para outros sites, envia só a origem, e
 *   não a URL completa (que pode conter tokens de e-mail em query string).
 * - `Permissions-Policy`: desliga recursos do navegador que o app não usa.
 * - `Content-Security-Policy`: apenas as diretivas que não exigem
 *   `script-src`. Uma CSP completa precisa de nonces e fica para depois.
 */
const securityHeaders = [
  {
    key: "Strict-Transport-Security",
    value: "max-age=31536000",
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value:
      "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
  },
  {
    key: "Content-Security-Policy",
    value:
      "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
  },
];

const nextConfig: NextConfig = {
  // Não anuncia o framework no cabeçalho `X-Powered-By`.
  poweredByHeader: false,

  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/",
        destination: "/dashboard",
      },
    ];
  },
};

export default nextConfig;
