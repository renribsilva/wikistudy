/** Destino padrão após o login quando não há `callbackUrl` válido. */
export const DEFAULT_LOGIN_REDIRECT = "/dashboard";

/**
 * Valida o destino pós-login vindo de `callbackUrl`.
 *
 * Aceita apenas caminhos internos sob `/dashboard`. Qualquer outro valor
 * (URL absoluta, `//host`, barra invertida, caracteres de controle, texto
 * longo demais, outra seção do site) volta para o destino padrão, o que
 * impede redirecionamento aberto para sites externos.
 *
 * @param value - Valor bruto recebido (ex.: `formData.get("callbackUrl")`).
 * @returns Caminho interno seguro (com query string, se houver).
 */
export function getSafeCallbackUrl(value: unknown): string {
  if (typeof value !== "string") return DEFAULT_LOGIN_REDIRECT;

  const raw = value.trim();

  if (raw.length === 0 || raw.length > 300) return DEFAULT_LOGIN_REDIRECT;
  if (!raw.startsWith("/") || raw.startsWith("//")) {
    return DEFAULT_LOGIN_REDIRECT;
  }
  // Barra invertida e caracteres de controle podem ser reinterpretados por
  // navegadores como `//` ou quebrar o cabeçalho Location.
  // eslint-disable-next-line no-control-regex
  if (/[\\\u0000-\u001f\u007f]/.test(raw)) return DEFAULT_LOGIN_REDIRECT;

  let url: URL;
  try {
    url = new URL(raw, "http://localhost");
  } catch {
    return DEFAULT_LOGIN_REDIRECT;
  }

  if (url.origin !== "http://localhost") return DEFAULT_LOGIN_REDIRECT;

  const path = url.pathname;
  if (path !== "/dashboard" && !path.startsWith("/dashboard/")) {
    return DEFAULT_LOGIN_REDIRECT;
  }

  return `${path}${url.search}`;
}
