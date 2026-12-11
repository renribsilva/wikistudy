/**
 * Normaliza um endereço IP para ser usado como identificador de limite.
 *
 * - IPv4 e IPv4 mapeado em IPv6 (`::ffff:1.2.3.4`): usa o IPv4.
 * - IPv6: usa só o prefixo /64, porque um único cliente costuma controlar
 *   o bloco inteiro e trocar de endereço dentro dele é trivial.
 * - Qualquer outra coisa: `"unknown"`.
 */
export function normalizeIp(raw: string | null | undefined): string {
  if (!raw) return "unknown";

  let ip = raw.trim().split("%")[0];
  if (!ip) return "unknown";

  if (ip.includes(".")) {
    const v4 = ip.slice(ip.lastIndexOf(":") + 1);
    return /^\d{1,3}(\.\d{1,3}){3}$/.test(v4) ? v4 : "unknown";
  }

  if (!ip.includes(":")) return "unknown";

  ip = ip.toLowerCase();
  const [head, tail, extra] = ip.split("::");
  if (extra !== undefined) return "unknown";

  const h = head ? head.split(":") : [];
  const t = tail === undefined ? null : tail ? tail.split(":") : [];

  let groups: string[];
  if (t === null) {
    groups = h;
  } else {
    const missing = 8 - h.length - t.length;
    if (missing < 0) return "unknown";
    groups = [...h, ...Array<string>(missing).fill("0"), ...t];
  }

  if (groups.length !== 8 || !groups.every((g) => /^[0-9a-f]{1,4}$/.test(g))) {
    return "unknown";
  }

  return groups
    .slice(0, 4)
    .map((g) => g.replace(/^0+(?=.)/, ""))
    .join(":");
}
