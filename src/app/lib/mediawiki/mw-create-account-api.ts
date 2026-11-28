import "server-only";

import {
  buildCookieHeader,
  extractCookieHeader,
  isTimeoutOrAbortError,
  MW_API_URL,
  parseMediaWikiJsonResponse,
  USER_AGENT,
} from "@/app/lib/mediawiki/mw-http";
import { createRequestSignal, DistributedLockLostError } from "./lock-lease";

export function isUsernameAlreadyExistsError(createaccount?: {
  status?: string;
  message?: string;
  messagecode?: string;
  code?: string;
}): boolean {
  const combinedText = [
    createaccount?.status,
    createaccount?.message,
    createaccount?.messagecode,
    createaccount?.code,
  ]
    .filter((v): v is string => typeof v === "string" && v.length > 0)
    .join(" ")
    .toLowerCase();

  return (
    combinedText.includes("userexists") ||
    combinedText.includes("username-exists") ||
    combinedText.includes("already exists") ||
    combinedText.includes("already in use") ||
    combinedText.includes("em uso") ||
    combinedText.includes("já existe")
  );
}

export function isExplicitCreationRejection(createaccount?: {
  status?: string;
  message?: string;
  messagecode?: string;
  code?: string;
}): boolean {
  const combinedText = [
    createaccount?.messagecode,
    createaccount?.code,
    createaccount?.message,
  ]
    .filter((v): v is string => typeof v === "string" && v.length > 0)
    .join(" ")
    .toLowerCase();

  return (
    combinedText.includes("noname") ||
    combinedText.includes("invalidusername") ||
    combinedText.includes("userblocked") ||
    combinedText.includes("passwordtoolong") ||
    combinedText.includes("passwordtooshort") ||
    combinedText.includes("password-too-short") ||
    combinedText.includes("password-too-long") ||
    combinedText.includes("createaccount-hook-aborted")
  );
}

export function resolveCanonicalUsername(
  apiUsername: string | undefined,
  fallbackUsername: string,
): string {
  return typeof apiUsername === "string" && apiUsername.trim().length > 0
    ? apiUsername.trim()
    : fallbackUsername;
}

export async function fetchMediaWikiUserId(
  username: string,
  leaseSignal: AbortSignal,
): Promise<number | null> {
  const userQueryUrl = new URL(MW_API_URL);
  userQueryUrl.searchParams.set("action", "query");
  userQueryUrl.searchParams.set("list", "users");
  userQueryUrl.searchParams.set("ususers", username);
  userQueryUrl.searchParams.set("format", "json");
  userQueryUrl.searchParams.set("formatversion", "2");

  try {
    const res = await fetch(userQueryUrl.toString(), {
      method: "GET",
      headers: { "User-Agent": USER_AGENT },
      cache: "no-store",
      signal: createRequestSignal(leaseSignal),
    });

    if (!res.ok) {
      console.warn(
        "[MediaWiki] Falha HTTP ao consultar userid via list=users:",
        { username, status: res.status },
      );
      return null;
    }

    const parsed = await parseMediaWikiJsonResponse(
      res,
      "consultar userid de conta existente",
    );
    if (!parsed.ok) {
      console.warn("[MediaWiki] Falha ao parsear resposta de list=users:", {
        username,
        error: parsed.error,
      });
      return null;
    }

    const data = parsed.data as {
      query?: {
        users?: Array<{
          userid?: number;
          missing?: boolean;
        }>;
      };
    };

    const mwUser = data?.query?.users?.[0];
    if (!mwUser || mwUser.missing) {
      return null;
    }

    return typeof mwUser.userid === "number" ? mwUser.userid : null;
  } catch (err) {
    if (leaseSignal.aborted) {
      throw new DistributedLockLostError();
    }
    console.warn("[MediaWiki] Erro ao consultar userid via list=users:", {
      username,
      err,
    });
    return null;
  }
}

export async function loginBureaucratSession(
  cookieJar: Map<string, string>,
  leaseSignal: AbortSignal,
): Promise<
  { ok: true } | { ok: false; status: number; error: string; details?: unknown }
> {
  const bureaucratUsername = process.env.MW_BUREAUCRAT_USERNAME?.trim();
  const bureaucratPassword = process.env.MW_BUREAUCRAT_PASSWORD;

  if (!bureaucratUsername || !bureaucratPassword) {
    return {
      ok: false,
      status: 500,
      error:
        "Credenciais do burocrata (MW_BUREAUCRAT_USERNAME / MW_BUREAUCRAT_PASSWORD) não configuradas.",
    };
  }

  const loginTokenUrl = new URL(MW_API_URL);
  loginTokenUrl.searchParams.set("action", "query");
  loginTokenUrl.searchParams.set("meta", "tokens");
  loginTokenUrl.searchParams.set("type", "login");
  loginTokenUrl.searchParams.set("format", "json");
  loginTokenUrl.searchParams.set("formatversion", "2");

  let loginTokenRes: Response;
  try {
    loginTokenRes = await fetch(loginTokenUrl.toString(), {
      method: "GET",
      headers: { "User-Agent": USER_AGENT },
      cache: "no-store",
      signal: createRequestSignal(leaseSignal),
    });
  } catch (fetchErr) {
    if (leaseSignal.aborted) {
      throw new DistributedLockLostError();
    }
    const isTimeout = isTimeoutOrAbortError(fetchErr);
    return {
      ok: false,
      status: isTimeout ? 504 : 502,
      error: isTimeout
        ? "Tempo limite esgotado ao obter token de login do burocrata."
        : "Falha de rede ao obter token de login do burocrata.",
    };
  }

  extractCookieHeader(loginTokenRes, cookieJar);

  if (!loginTokenRes.ok) {
    return {
      ok: false,
      status: 502,
      error: `Falha ao obter token de login do burocrata (HTTP ${loginTokenRes.status}).`,
    };
  }

  const parsedLoginToken = await parseMediaWikiJsonResponse(
    loginTokenRes,
    "obter token de login do burocrata",
  );
  if (!parsedLoginToken.ok) {
    return {
      ok: false,
      status: 502,
      error: parsedLoginToken.error,
    };
  }

  const loginTokenData = parsedLoginToken.data as {
    query?: { tokens?: { logintoken?: string } };
  };
  const loginToken = loginTokenData?.query?.tokens?.logintoken;

  if (!loginToken) {
    return {
      ok: false,
      status: 400,
      error: "Não foi possível obter logintoken para o burocrata.",
      details: loginTokenData,
    };
  }

  const loginBody = new URLSearchParams({
    action: "login",
    lgname: bureaucratUsername,
    lgpassword: bureaucratPassword,
    lgtoken: loginToken,
    format: "json",
    formatversion: "2",
  });

  const cookieHeaderBeforeLogin = buildCookieHeader(cookieJar);

  let loginRes: Response;
  try {
    loginRes = await fetch(MW_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": USER_AGENT,
        ...(cookieHeaderBeforeLogin ? { Cookie: cookieHeaderBeforeLogin } : {}),
      },
      body: loginBody.toString(),
      cache: "no-store",
      signal: createRequestSignal(leaseSignal),
    });
  } catch (fetchErr) {
    if (leaseSignal.aborted) {
      throw new DistributedLockLostError();
    }
    const isTimeout = isTimeoutOrAbortError(fetchErr);
    return {
      ok: false,
      status: isTimeout ? 504 : 502,
      error: isTimeout
        ? "Tempo limite esgotado ao autenticar burocrata no MediaWiki."
        : "Falha de rede ao autenticar burocrata no MediaWiki.",
    };
  }

  extractCookieHeader(loginRes, cookieJar);

  if (!loginRes.ok) {
    return {
      ok: false,
      status: 502,
      error: `Falha no login do burocrata no MediaWiki (HTTP ${loginRes.status}).`,
    };
  }

  const parsedLogin = await parseMediaWikiJsonResponse(
    loginRes,
    "autenticar burocrata",
  );
  if (!parsedLogin.ok) {
    return {
      ok: false,
      status: 502,
      error: parsedLogin.error,
    };
  }

  const loginData = parsedLogin.data as {
    login?: { result?: string; reason?: string };
  };

  if (loginData?.login?.result !== "Success") {
    return {
      ok: false,
      status: 401,
      error:
        loginData?.login?.reason ??
        "Falha ao autenticar a conta de burocrata no MediaWiki.",
      details: loginData,
    };
  }

  return { ok: true };
}
