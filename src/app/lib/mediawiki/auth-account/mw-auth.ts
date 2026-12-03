// Verifica se as credenciais do MediaWiki estão operacionais.
import "server-only";

import { MW_REQUEST_TIMEOUT_MS } from "../times";
import { MwLoginResult } from "./classes-types";
import {
  buildCookieHeader,
  extractCookieHeader,
  handleResponseReadFailure,
  MW_API_URL,
  parseMediaWikiJsonResponse,
  USER_AGENT,
} from "./mw-http";
import { createCombinedSignal } from "./helpers/auth-helpers";
import { isTimeoutOrAbortError } from "./helpers/mw-http-helpers";
import { DistributedLockLostError } from "../lock-lease/classes-types";

export async function verifyMediaWikiCredentials(
  username: string,
  password: string,
  externalSignal?: AbortSignal,
): Promise<MwLoginResult> {
  if (externalSignal?.aborted) {
    throw new DistributedLockLostError();
  }

  const cookieJar = new Map<string, string>();

  const tokenUrl = new URL(MW_API_URL);
  tokenUrl.searchParams.set("action", "query");
  tokenUrl.searchParams.set("meta", "tokens");
  tokenUrl.searchParams.set("type", "login");
  tokenUrl.searchParams.set("format", "json");
  tokenUrl.searchParams.set("formatversion", "2");

  // Primeira requisição: obtenção do token.
  const tokenSignal = createCombinedSignal(
    MW_REQUEST_TIMEOUT_MS,
    externalSignal,
  );

  let tokenRes: Response;

  try {
    tokenRes = await fetch(tokenUrl.toString(), {
      method: "GET",
      headers: { "User-Agent": USER_AGENT },
      cache: "no-store",
      signal: tokenSignal,
    });
  } catch (err) {
    if (externalSignal?.aborted) {
      throw new DistributedLockLostError();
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
    throw new DistributedLockLostError();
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

  if (externalSignal?.aborted) {
    throw new DistributedLockLostError();
  }

  if (parsedToken.ok === false) {
    if (parsedToken.failure === "transport") {
      const readFailure = handleResponseReadFailure(
        externalSignal,
        tokenSignal,
        "obter token de autenticação",
      );

      if (externalSignal?.aborted) {
        throw new DistributedLockLostError();
      }

      return readFailure;
    }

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
    throw new DistributedLockLostError();
  }

  const formBody = new URLSearchParams({
    action: "login",
    lgname: username,
    lgpassword: password,
    lgtoken: loginToken,
    format: "json",
    formatversion: "2",
  });

  // Segunda requisição: autenticação.
  const loginSignal = createCombinedSignal(
    MW_REQUEST_TIMEOUT_MS,
    externalSignal,
  );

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
      signal: loginSignal,
    });
  } catch (err) {
    if (externalSignal?.aborted) {
      throw new DistributedLockLostError();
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
    throw new DistributedLockLostError();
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

  if (externalSignal?.aborted) {
    throw new DistributedLockLostError();
  }

  if (parsedLogin.ok === false) {
    if (parsedLogin.failure === "transport") {
      const readFailure = handleResponseReadFailure(
        externalSignal,
        loginSignal,
        "autenticar conta",
      );

      if (externalSignal?.aborted) {
        throw new DistributedLockLostError();
      }

      return readFailure;
    }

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

  if (externalSignal?.aborted) {
    throw new DistributedLockLostError();
  }

  console.info("[MediaWiki] Autenticação confirmada:", username);

  return { ok: true };
}
