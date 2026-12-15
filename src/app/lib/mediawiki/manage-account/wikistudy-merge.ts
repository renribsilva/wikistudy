import "server-only";

import { loginBureaucratSession } from "../auth-account/mw-auth";
import {
  buildCookieHeader,
  extractCookieHeader,
  MW_API_URL,
  MEDIAWIKI_BASE_URL,
  parseMediaWikiJsonResponse,
  USER_AGENT,
} from "../auth-account/mw-http";
import { createCombinedSignal } from "../auth-account/helpers/mw-auth-helpers";
import { MW_REQUEST_TIMEOUT_MS } from "../times";

const INSTITUTIONAL_MW_USERNAME =
  process.env.MEDIAWIKI_INSTITUTIONAL_USERNAME?.trim();

export type WikiStudyMergeDeleteResult =
  | {
      ok: true;
      from: string;
      to: string;
      failedPages: unknown[];
    }
  | {
      ok: false;
      status: number;
      code: string;
      error: string;
    };

function failure(
  status: number,
  code: string,
  error: string,
): WikiStudyMergeDeleteResult {
  return { ok: false, status, code, error };
}

function getMediaWikiError(data: Record<string, unknown>): string | null {
  const error = data.error;

  if (typeof error !== "object" || error === null) {
    return null;
  }

  const info = (error as { info?: unknown }).info;

  return typeof info === "string" ? info : "A MediaWiki rejeitou a operação.";
}

/**
 * Mescla a conta MediaWiki individual na conta institucional
 * e exclui a conta de origem.
 */
export async function mergeAndDeleteMediaWikiAccount(
  mwUsername: string,
): Promise<WikiStudyMergeDeleteResult> {
  const from = mwUsername.trim();
  const to = INSTITUTIONAL_MW_USERNAME;

  if (!MEDIAWIKI_BASE_URL) {
    return failure(
      500,
      "MEDIAWIKI_URL_MISSING",
      "A URL da MediaWiki não está configurada.",
    );
  }

  if (!INSTITUTIONAL_MW_USERNAME) {
    return failure(
      500,
      "INSTITUTIONAL_ACCOUNT_MISSING",
      "A conta institucional da MediaWiki não está configurada.",
    );
  }

  if (!from) {
    return failure(
      400,
      "INVALID_SOURCE_ACCOUNT",
      "A conta MediaWiki de origem não foi informada.",
    );
  }

  if (from.toLowerCase() === to.toLowerCase()) {
    return failure(
      400,
      "INVALID_SOURCE_ACCOUNT",
      "A conta institucional não pode ser usada como origem.",
    );
  }

  const cookieJar = new Map<string, string>();

  // A autenticação existente já controla seus próprios timeouts.
  const login = await loginBureaucratSession(
    cookieJar,
    new AbortController().signal,
  );

  if (login.ok === false) {
    return failure(login.status, "BUREAUCRAT_LOGIN_FAILED", login.error);
  }

  // Obtém o token CSRF usando a sessão autenticada.
  const tokenUrl = new URL(MW_API_URL);
  tokenUrl.searchParams.set("action", "query");
  tokenUrl.searchParams.set("meta", "tokens");
  tokenUrl.searchParams.set("type", "csrf");
  tokenUrl.searchParams.set("format", "json");
  tokenUrl.searchParams.set("formatversion", "2");

  const tokenSignal = createCombinedSignal(MW_REQUEST_TIMEOUT_MS);

  let tokenResponse: Response;

  try {
    tokenResponse = await fetch(tokenUrl.toString(), {
      method: "GET",
      headers: {
        "User-Agent": USER_AGENT,
        Cookie: buildCookieHeader(cookieJar),
      },
      cache: "no-store",
      signal: tokenSignal,
    });
  } catch (error) {
    console.error("[WikiStudyMerge] Falha ao obter token CSRF:", error);

    return failure(
      tokenSignal.aborted ? 504 : 502,
      tokenSignal.aborted ? "CSRF_TOKEN_TIMEOUT" : "CSRF_TOKEN_TRANSPORT",
      "Não foi possível obter o token de segurança da MediaWiki.",
    );
  }

  extractCookieHeader(tokenResponse, cookieJar);

  if (!tokenResponse.ok) {
    return failure(
      tokenResponse.status,
      "CSRF_TOKEN_HTTP_ERROR",
      `Falha ao obter token CSRF (HTTP ${tokenResponse.status}).`,
    );
  }

  const parsedToken = await parseMediaWikiJsonResponse(
    tokenResponse,
    "obter token CSRF para mesclagem",
  );

  if (parsedToken.ok === false) {
    return failure(502, "CSRF_TOKEN_INVALID_RESPONSE", parsedToken.error);
  }

  const tokenData = parsedToken.data as {
    query?: {
      tokens?: {
        csrftoken?: string;
      };
    };
  };

  const csrfToken = tokenData.query?.tokens?.csrftoken;

  if (!csrfToken) {
    return failure(
      502,
      "CSRF_TOKEN_MISSING",
      "A MediaWiki não retornou um token CSRF válido.",
    );
  }

  // Executa o merge e a exclusão da conta de origem.
  const body = new URLSearchParams({
    action: "wikistudymerge",
    from,
    to,
    delete: "1",
    token: csrfToken,
    format: "json",
    formatversion: "2",
  });

  const cookieHeader = buildCookieHeader(cookieJar);
  const mergeSignal = createCombinedSignal(MW_REQUEST_TIMEOUT_MS);

  let mergeResponse: Response;

  try {
    mergeResponse = await fetch(MW_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": USER_AGENT,
        Cookie: cookieHeader,
      },
      body: body.toString(),
      cache: "no-store",
      signal: mergeSignal,
    });
  } catch (error) {
    console.error("[WikiStudyMerge] Falha na execução:", {
      from,
      to,
      error,
    });

    return failure(
      mergeSignal.aborted ? 504 : 502,
      mergeSignal.aborted ? "MERGE_TIMEOUT" : "MERGE_TRANSPORT",
      "Não foi possível confirmar o resultado da operação na MediaWiki.",
    );
  }

  if (!mergeResponse.ok) {
    return failure(
      mergeResponse.status,
      "MERGE_HTTP_ERROR",
      `A MediaWiki retornou HTTP ${mergeResponse.status} durante a mesclagem.`,
    );
  }

  const parsedMerge = await parseMediaWikiJsonResponse(
    mergeResponse,
    "mesclar e excluir conta MediaWiki",
  );

  if (parsedMerge.ok === false) {
    return failure(502, "MERGE_INVALID_RESPONSE", parsedMerge.error);
  }

  const apiError = getMediaWikiError(parsedMerge.data);

  if (apiError) {
    const errorData = parsedMerge.data.error;

    console.error("[WikiStudyMerge] Erro retornado pela API MediaWiki:", {
      from,
      to,
      code:
        typeof errorData === "object" && errorData !== null
          ? (errorData as { code?: unknown }).code
          : undefined,
      info: apiError,
    });

    return failure(502, "MERGE_API_ERROR", apiError);
  }

  const result = parsedMerge.data.wikistudymerge as
    | {
        status?: unknown;
        from?: unknown;
        to?: unknown;
        failed_pages?: unknown;
      }
    | undefined;

  if (
    !result ||
    result.status !== "deleted" ||
    result.from !== from ||
    result.to !== to ||
    !Array.isArray(result.failed_pages)
  ) {
    console.error("[WikiStudyMerge] Resposta inesperada:", {
      from,
      to,
      response: parsedMerge.data,
    });

    return failure(
      502,
      "MERGE_UNCONFIRMED",
      "A MediaWiki não confirmou a mesclagem e exclusão da conta.",
    );
  }

  if (result.failed_pages.length > 0) {
    console.warn("[WikiStudyMerge] Conta excluída com páginas não movidas:", {
      from,
      to,
      failedPages: result.failed_pages,
    });
  }

  return {
    ok: true,
    from,
    to,
    failedPages: result.failed_pages,
  };
}
