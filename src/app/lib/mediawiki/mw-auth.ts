//Verifica se as credenciais do MediaWiki estão operacionais
import "server-only";

import {
  buildCookieHeader,
  extractCookieHeader,
  isTimeoutOrAbortError,
  MW_API_URL,
  MW_REQUEST_TIMEOUT_MS,
  parseMediaWikiJsonResponse,
  USER_AGENT,
} from "./mw-http";

export type MwLoginResult =
  | { ok: true }
  | { ok: false; status: number; error: string };

const LEASE_ABORT_ERROR_MESSAGE =
  "Operação cancelada porque o bloqueio de criação foi perdido ou expirado.";

function createCombinedSignal(
  timeoutMs: number,
  externalSignal?: AbortSignal,
): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  if (!externalSignal) {
    return timeoutSignal;
  }

  if (typeof AbortSignal.any === "function") {
    return AbortSignal.any([timeoutSignal, externalSignal]);
  }

  const controller = new AbortController();

  const cleanup = () => {
    timeoutSignal.removeEventListener("abort", handleTimeoutAbort);
    externalSignal.removeEventListener("abort", handleExternalAbort);
  };

  const handleTimeoutAbort = () => {
    if (!controller.signal.aborted) {
      controller.abort(timeoutSignal.reason);
    }
    cleanup();
  };

  const handleExternalAbort = () => {
    if (!controller.signal.aborted) {
      controller.abort(
        externalSignal.reason ?? new Error(LEASE_ABORT_ERROR_MESSAGE),
      );
    }
    cleanup();
  };

  if (timeoutSignal.aborted) {
    handleTimeoutAbort();
    return controller.signal;
  }

  if (externalSignal.aborted) {
    handleExternalAbort();
    return controller.signal;
  }

  timeoutSignal.addEventListener("abort", handleTimeoutAbort, { once: true });
  externalSignal.addEventListener("abort", handleExternalAbort, { once: true });

  return controller.signal;
}

export async function verifyMediaWikiCredentials(
  username: string,
  password: string,
  externalSignal?: AbortSignal,
): Promise<MwLoginResult> {
  if (externalSignal?.aborted) {
    return {
      ok: false,
      status: 409,
      error: LEASE_ABORT_ERROR_MESSAGE,
    };
  }

  const cookieJar = new Map<string, string>();

  const tokenUrl = new URL(MW_API_URL);
  tokenUrl.searchParams.set("action", "query");
  tokenUrl.searchParams.set("meta", "tokens");
  tokenUrl.searchParams.set("type", "login");
  tokenUrl.searchParams.set("format", "json");
  tokenUrl.searchParams.set("formatversion", "2");

  let tokenRes: Response;
  try {
    tokenRes = await fetch(tokenUrl.toString(), {
      method: "GET",
      headers: { "User-Agent": USER_AGENT },
      cache: "no-store",
      signal: createCombinedSignal(MW_REQUEST_TIMEOUT_MS, externalSignal),
    });
  } catch (err) {
    if (externalSignal?.aborted) {
      throw new DOMException("Operação cancelada.", "AbortError");
    }
    const timeout = isTimeoutOrAbortError(err);
    return {
      ok: false,
      status: timeout ? 504 : 502,
      error: timeout
        ? "Tempo limite ao solicitar token de autenticação do MediaWiki."
        : "Falha de comunicação com o MediaWiki.",
    };
  }

  if (externalSignal?.aborted) {
    throw new DOMException("Operação cancelada.", "AbortError");
  }

  extractCookieHeader(tokenRes, cookieJar);

  if (!tokenRes.ok) {
    return {
      ok: false,
      status: 502,
      error: `Falha ao obter token de login (HTTP ${tokenRes.status}).`,
    };
  }

  const parsedToken = await parseMediaWikiJsonResponse(
    tokenRes,
    "obter token de autenticação",
  );
  if (!parsedToken.ok) {
    return {
      ok: false,
      status: 502,
      error: parsedToken.error,
    };
  }

  const tokenData = parsedToken.data as {
    query?: { tokens?: { logintoken?: string } };
  };
  const loginToken = tokenData.query?.tokens?.logintoken;

  if (!loginToken) {
    return {
      ok: false,
      status: 502,
      error: "O MediaWiki não forneceu o token de autenticação.",
    };
  }

  if (externalSignal?.aborted) {
    throw new DOMException("Operação cancelada.", "AbortError");
  }

  const formBody = new URLSearchParams({
    action: "login",
    lgname: username,
    lgpassword: password,
    lgtoken: loginToken,
    format: "json",
    formatversion: "2",
  });

  let loginRes: Response;
  try {
    loginRes = await fetch(MW_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": USER_AGENT,
        Cookie: buildCookieHeader(cookieJar),
      },
      body: formBody.toString(),
      cache: "no-store",
      signal: createCombinedSignal(MW_REQUEST_TIMEOUT_MS, externalSignal),
    });
  } catch (err) {
    if (externalSignal?.aborted) {
      throw new DOMException("Operação cancelada.", "AbortError");
    }
    const timeout = isTimeoutOrAbortError(err);
    return {
      ok: false,
      status: timeout ? 504 : 502,
      error: timeout
        ? "Tempo limite ao autenticar no MediaWiki."
        : "Falha de comunicação durante a autenticação no MediaWiki.",
    };
  }

  if (externalSignal?.aborted) {
    throw new DOMException("Operação cancelada.", "AbortError");
  }

  extractCookieHeader(loginRes, cookieJar);

  if (!loginRes.ok) {
    return {
      ok: false,
      status: 502,
      error: `Falha na requisição de autenticação (HTTP ${loginRes.status}).`,
    };
  }

  const parsedLogin = await parseMediaWikiJsonResponse(
    loginRes,
    "autenticar conta no MediaWiki",
  );
  if (!parsedLogin.ok) {
    return {
      ok: false,
      status: 502,
      error: parsedLogin.error,
    };
  }

  const loginData = parsedLogin.data as {
    login?: {
      result?: string;
      lgusername?: string;
      reason?: string;
      message?: string;
    };
  };

  if (loginData.login?.result !== "Success") {
    console.warn("[MediaWiki] Falha na verificação de credenciais:", {
      username,
      result: loginData.login?.result ?? "UNKNOWN",
      reason: loginData.login?.reason,
    });

    return {
      ok: false,
      status: 401,
      error:
        loginData.login?.reason ??
        loginData.login?.message ??
        `O MediaWiki não confirmou a autenticação (resultado: ${loginData.login?.result ?? "desconhecido"}).`,
    };
  }

  const authenticatedUsername = loginData.login?.lgusername?.trim();
  if (
    authenticatedUsername &&
    authenticatedUsername.replaceAll("_", " ").toLowerCase() !==
      username.trim().replaceAll("_", " ").toLowerCase()
  ) {
    console.warn("[MediaWiki] Usuário autenticado diverge do esperado:", {
      expectedUsername: username,
      authenticatedUsername,
    });

    return {
      ok: false,
      status: 401,
      error:
        "A sessão autenticada no MediaWiki não corresponde ao usuário esperado.",
    };
  }

  console.info("[MediaWiki] Autenticação confirmada:", username);
  return { ok: true };
}
