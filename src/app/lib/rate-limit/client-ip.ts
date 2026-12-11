import "server-only";
import { headers } from "next/headers";
import { normalizeIp } from "./ip-utils";

/**
 * IP do cliente da requisição atual, normalizado.
 *
 * @remarks
 * Na Vercel, `x-real-ip` e `x-forwarded-for` são definidos pela própria
 * plataforma com o IP de quem fez a requisição (valores enviados pelo
 * cliente são sobrescritos), então é seguro confiar neles. Fora da Vercel
 * esses cabeçalhos podem ser forjados; não use este valor para segurança
 * sem um proxy confiável na frente.
 *
 * Em desenvolvimento local não há proxy e o resultado é `"unknown"`: todos
 * compartilham o mesmo contador.
 */
export async function getClientIp(): Promise<string> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",")[0];
  return normalizeIp(h.get("x-real-ip") ?? forwarded);
}
