import { MwLoginResult } from "../auth-account/classes-types";
import { DistributedLockLostError } from "../lock-lease/classes-types";
import { isTimeoutOrAbortError } from "./helpers/mw-http-helpers";

export function handleResponseReadFailure(
  externalSignal: AbortSignal | undefined,
  requestSignal: AbortSignal,
  context: string,
): MwLoginResult {
  if (externalSignal?.aborted) {
    throw new DistributedLockLostError();
  }

  if (requestSignal.aborted && isTimeoutOrAbortError(requestSignal.reason)) {
    return {
      ok: false,
      status: 504,
      error: `Tempo limite ao ${context} no MediaWiki.`,
    };
  }

  return {
    ok: false,
    status: 502,
    error: `Falha de comunicação ao ${context} no MediaWiki.`,
  };
}

const MEDIAWIKI_URL = process.env.MEDIAWIKI_URL!;

export const MW_API_URL = `${MEDIAWIKI_URL.replace(/\/$/, "")}/api.php`;
export const USER_AGENT = "WikiStudyNextJS/1.0";

export type ParsedJsonResult =
  | { ok: true; data: Record<string, unknown>; error?: undefined }
  | {
      ok: false;
      data?: undefined;
      error: string;
      failure?: "transport" | "invalid-response";
    };

export async function parseMediaWikiJsonResponse(
  res: Response,
  contextLabel: string,
): Promise<ParsedJsonResult> {
  let rawText: string;

  // A leitura do corpo pode falhar mesmo depois de o fetch ter retornado.
  try {
    rawText = await res.text();
  } catch (err) {
    console.error(`[MediaWiki response read failed] ${contextLabel}:`, err);

    return {
      ok: false,
      failure: "transport",
      error: `Falha de comunicação ao ler a resposta do MediaWiki ao ${contextLabel}.`,
    };
  }

  // Interpretação do JSON.
  try {
    const parsed: unknown = JSON.parse(rawText);

    if (
      typeof parsed !== "object" ||
      parsed === null ||
      Array.isArray(parsed)
    ) {
      return {
        ok: false,
        failure: "invalid-response",
        error: `Resposta JSON inesperada do MediaWiki ao ${contextLabel}.`,
      };
    }

    return {
      ok: true,
      data: parsed as Record<string, unknown>,
    };
  } catch {
    const snippet = rawText.trim().slice(0, 160);

    console.error(
      `[MediaWiki non-JSON response] ${contextLabel} (HTTP ${res.status}):`,
      snippet,
    );

    return {
      ok: false,
      failure: "invalid-response",
      error: `O MediaWiki retornou uma resposta inválida (não-JSON) ao ${contextLabel} (HTTP ${res.status}).`,
    };
  }
}

export function buildCookieHeader(cookieJar: Map<string, string>): string {
  return Array.from(cookieJar.entries())
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
}

export function extractCookieHeader(
  res: Response,
  cookieJar: Map<string, string>,
): void {
  const setCookies =
    typeof res.headers.getSetCookie === "function"
      ? res.headers.getSetCookie()
      : [];

  for (const rawCookie of setCookies) {
    const firstPart = rawCookie.split(";", 1)[0]?.trim();
    if (!firstPart) continue;

    const eqIndex = firstPart.indexOf("=");
    if (eqIndex <= 0) continue;

    const name = firstPart.slice(0, eqIndex).trim();
    const value = firstPart.slice(eqIndex + 1).trim();

    const isExpiredByDate = /expires=([^;]+)/i.exec(rawCookie);
    const isZeroMaxAge = /max-age\s*=\s*0\b/i.test(rawCookie);
    const expiredDate = isExpiredByDate ? Date.parse(isExpiredByDate[1]) : NaN;

    if (
      isZeroMaxAge ||
      (!Number.isNaN(expiredDate) && expiredDate <= Date.now())
    ) {
      cookieJar.delete(name);
      continue;
    }

    cookieJar.set(name, value);
  }
}
