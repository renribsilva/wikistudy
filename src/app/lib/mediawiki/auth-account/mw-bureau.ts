import "server-only";

import {
  buildCookieHeader,
  extractCookieHeader,
  MW_API_URL,
  parseMediaWikiJsonResponse,
  USER_AGENT,
} from "@/app/lib/mediawiki/auth-account/mw-http";
import { DistributedLockLostError } from "../lock-lease/classes-types";
import { createRequestSignal } from "./helpers/auth-helpers";
import { isTimeoutOrAbortError } from "./helpers/mw-http-helpers";

export type HasSysopGroupResult =
  | { ok: true; hasSysop: boolean }
  | { ok: false; error: string; inconclusive: boolean };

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
  if (leaseSignal.aborted) {
    throw new DistributedLockLostError();
  }

  const userQueryUrl = new URL(MW_API_URL);
  userQueryUrl.searchParams.set("action", "query");
  userQueryUrl.searchParams.set("list", "users");
  userQueryUrl.searchParams.set("ususers", username);
  userQueryUrl.searchParams.set("format", "json");
  userQueryUrl.searchParams.set("formatversion", "2");

  const requestSignal = createRequestSignal(leaseSignal);

  try {
    const res = await fetch(userQueryUrl.toString(), {
      method: "GET",
      headers: { "User-Agent": USER_AGENT },
      cache: "no-store",
      signal: requestSignal,
    });

    if (leaseSignal.aborted) {
      throw new DistributedLockLostError();
    }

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

    if (leaseSignal.aborted) {
      throw new DistributedLockLostError();
    }

    if (!parsed.ok) {
      const isReadTimeout =
        requestSignal.aborted && isTimeoutOrAbortError(requestSignal.reason);

      console.warn(
        isReadTimeout
          ? "[MediaWiki] Timeout durante leitura da resposta de list=users:"
          : "[MediaWiki] Falha ao parsear resposta de list=users:",
        {
          username,
          timeout: isReadTimeout,
          error: parsed.error,
        },
      );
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

    const userId = mwUser.userid;

    return typeof userId === "number" &&
      Number.isSafeInteger(userId) &&
      userId > 0
      ? userId
      : null;
  } catch (err) {
    if (leaseSignal.aborted) {
      throw new DistributedLockLostError();
    }
    const isTimeout = isTimeoutOrAbortError(err);
    console.warn(
      isTimeout
        ? "[MediaWiki] Timeout ao consultar userid via list=users:"
        : "[MediaWiki] Erro ao consultar userid via list=users:",
      {
        username,
        timeout: isTimeout,
        err,
      },
    );
    return null;
  }
}

export async function loginBureaucratSession(
  cookieJar: Map<string, string>,
  leaseSignal: AbortSignal,
): Promise<
  { ok: true } | { ok: false; status: number; error: string; details?: unknown }
> {
  if (leaseSignal.aborted) {
    throw new DistributedLockLostError();
  }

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

  const tokenSignal = createRequestSignal(leaseSignal);

  let loginTokenRes: Response;
  try {
    loginTokenRes = await fetch(loginTokenUrl.toString(), {
      method: "GET",
      headers: { "User-Agent": USER_AGENT },
      cache: "no-store",
      signal: tokenSignal,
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

  if (leaseSignal.aborted) {
    throw new DistributedLockLostError();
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

  if (leaseSignal.aborted) {
    throw new DistributedLockLostError();
  }

  if (!parsedLoginToken.ok) {
    const isReadTimeout =
      tokenSignal.aborted && isTimeoutOrAbortError(tokenSignal.reason);

    return {
      ok: false,
      status: isReadTimeout ? 504 : 502,
      error: isReadTimeout
        ? "Tempo limite esgotado ao ler token de login do burocrata."
        : parsedLoginToken.error,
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

  if (leaseSignal.aborted) {
    throw new DistributedLockLostError();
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
  const loginSignal = createRequestSignal(leaseSignal);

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
      signal: loginSignal,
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

  if (leaseSignal.aborted) {
    throw new DistributedLockLostError();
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

  if (leaseSignal.aborted) {
    throw new DistributedLockLostError();
  }

  if (!parsedLogin.ok) {
    const isReadTimeout =
      loginSignal.aborted && isTimeoutOrAbortError(loginSignal.reason);

    return {
      ok: false,
      status: isReadTimeout ? 504 : 502,
      error: isReadTimeout
        ? "Tempo limite esgotado ao ler resposta de autenticação do burocrata."
        : parsedLogin.error,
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

  if (leaseSignal.aborted) {
    throw new DistributedLockLostError();
  }

  return { ok: true };
}

export async function grantSysopGroupToColab(
  targetUsername: string,
  cookieJar: Map<string, string>,
  leaseSignal: AbortSignal,
): Promise<{ ok: true } | { ok: false; error: string; details?: unknown }> {
  if (leaseSignal.aborted) {
    throw new DistributedLockLostError();
  }

  const authedCookieHeader = buildCookieHeader(cookieJar);

  const tokenUrl = new URL(MW_API_URL);
  tokenUrl.searchParams.set("action", "query");
  tokenUrl.searchParams.set("meta", "tokens");
  tokenUrl.searchParams.set("type", "userrights");
  tokenUrl.searchParams.set("format", "json");
  tokenUrl.searchParams.set("formatversion", "2");

  const tokenSignal = createRequestSignal(leaseSignal);

  let tokenRes: Response;
  try {
    tokenRes = await fetch(tokenUrl.toString(), {
      method: "GET",
      headers: {
        "User-Agent": USER_AGENT,
        ...(authedCookieHeader ? { Cookie: authedCookieHeader } : {}),
      },
      cache: "no-store",
      signal: tokenSignal,
    });
  } catch (fetchErr) {
    if (leaseSignal.aborted) {
      throw new DistributedLockLostError();
    }
    const isTimeout = isTimeoutOrAbortError(fetchErr);
    return {
      ok: false,
      error: isTimeout
        ? "Tempo limite esgotado ao obter token userrights para colab."
        : "Falha de rede ao obter token userrights para colab.",
    };
  }

  if (leaseSignal.aborted) {
    throw new DistributedLockLostError();
  }

  extractCookieHeader(tokenRes, cookieJar);

  if (!tokenRes.ok) {
    return {
      ok: false,
      error: `Falha ao obter token de permissões no MediaWiki (HTTP ${tokenRes.status}).`,
    };
  }

  const parsedToken = await parseMediaWikiJsonResponse(
    tokenRes,
    "obter token userrights para colab",
  );

  if (leaseSignal.aborted) {
    throw new DistributedLockLostError();
  }

  if (!parsedToken.ok) {
    const isReadTimeout =
      tokenSignal.aborted && isTimeoutOrAbortError(tokenSignal.reason);

    return {
      ok: false,
      error: isReadTimeout
        ? "Tempo limite esgotado ao ler token userrights para colab."
        : parsedToken.error,
    };
  }

  const rightsToken = (
    parsedToken.data as { query?: { tokens?: { userrightstoken?: string } } }
  )?.query?.tokens?.userrightstoken;

  if (!rightsToken) {
    return {
      ok: false,
      error: "Token userrights ausente na resposta do MediaWiki.",
      details: parsedToken.data,
    };
  }

  if (leaseSignal.aborted) {
    throw new DistributedLockLostError();
  }

  const formBody = new URLSearchParams({
    action: "userrights",
    user: targetUsername,
    add: "sysop",
    token: rightsToken,
    format: "json",
    formatversion: "2",
  });

  const rightsSignal = createRequestSignal(leaseSignal);

  let rightsRes: Response;
  try {
    rightsRes = await fetch(MW_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": USER_AGENT,
        ...(buildCookieHeader(cookieJar)
          ? { Cookie: buildCookieHeader(cookieJar) }
          : {}),
      },
      body: formBody.toString(),
      cache: "no-store",
      signal: rightsSignal,
    });
  } catch (fetchErr) {
    if (leaseSignal.aborted) {
      throw new DistributedLockLostError();
    }
    const isTimeout = isTimeoutOrAbortError(fetchErr);
    return {
      ok: false,
      error: isTimeout
        ? "Tempo limite esgotado ao atribuir grupo sysop ao colab no MediaWiki."
        : "Falha de rede ao atribuir grupo sysop ao colab no MediaWiki.",
    };
  }

  if (leaseSignal.aborted) {
    throw new DistributedLockLostError();
  }

  extractCookieHeader(rightsRes, cookieJar);

  if (!rightsRes.ok) {
    return {
      ok: false,
      error: `Falha ao atribuir grupo sysop ao colab no MediaWiki (HTTP ${rightsRes.status}).`,
    };
  }

  const parsedRights = await parseMediaWikiJsonResponse(
    rightsRes,
    "atribuir grupo sysop ao colab",
  );

  if (leaseSignal.aborted) {
    throw new DistributedLockLostError();
  }

  if (!parsedRights.ok) {
    const isReadTimeout =
      rightsSignal.aborted && isTimeoutOrAbortError(rightsSignal.reason);

    return {
      ok: false,
      error: isReadTimeout
        ? "Tempo limite esgotado ao ler resposta de atribuição do grupo sysop ao colab."
        : parsedRights.error,
    };
  }

  const rightsData = parsedRights.data as {
    userrights?: { added?: string[]; name?: string };
    error?: { code?: string; info?: string };
  };

  if (rightsData.error) {
    return {
      ok: false,
      error:
        rightsData.error.info ??
        `Erro da API do MediaWiki ao conceder sysop ao colab (${rightsData.error.code ?? "unknown"}).`,
      details: rightsData,
    };
  }

  if (leaseSignal.aborted) {
    throw new DistributedLockLostError();
  }

  const groupsUrl = new URL(MW_API_URL);
  groupsUrl.searchParams.set("action", "query");
  groupsUrl.searchParams.set("list", "users");
  groupsUrl.searchParams.set("ususers", targetUsername);
  groupsUrl.searchParams.set("usprop", "groups");
  groupsUrl.searchParams.set("format", "json");
  groupsUrl.searchParams.set("formatversion", "2");

  const groupsCookieHeader = buildCookieHeader(cookieJar);
  const groupsSignal = createRequestSignal(leaseSignal);

  let groupsRes: Response;
  try {
    groupsRes = await fetch(groupsUrl.toString(), {
      method: "GET",
      headers: {
        "User-Agent": USER_AGENT,
        ...(groupsCookieHeader ? { Cookie: groupsCookieHeader } : {}),
      },
      cache: "no-store",
      signal: groupsSignal,
    });
  } catch (fetchErr) {
    if (leaseSignal.aborted) {
      throw new DistributedLockLostError();
    }
    const isTimeout = isTimeoutOrAbortError(fetchErr);
    return {
      ok: false,
      error: isTimeout
        ? "Tempo limite esgotado ao confirmar grupo sysop do usuário no MediaWiki."
        : "Falha de rede ao confirmar grupo sysop do usuário no MediaWiki.",
    };
  }

  if (leaseSignal.aborted) {
    throw new DistributedLockLostError();
  }

  extractCookieHeader(groupsRes, cookieJar);

  if (!groupsRes.ok) {
    return {
      ok: false,
      error: `Falha ao consultar grupos do usuário no MediaWiki (HTTP ${groupsRes.status}).`,
    };
  }

  const parsedGroups = await parseMediaWikiJsonResponse(
    groupsRes,
    "confirmar grupo sysop do usuário",
  );

  if (leaseSignal.aborted) {
    throw new DistributedLockLostError();
  }

  if (!parsedGroups.ok) {
    const isReadTimeout =
      groupsSignal.aborted && isTimeoutOrAbortError(groupsSignal.reason);

    return {
      ok: false,
      error: isReadTimeout
        ? "Tempo limite esgotado ao ler grupos do usuário no MediaWiki."
        : parsedGroups.error,
    };
  }

  const groupsData = parsedGroups.data as {
    query?: {
      users?: Array<{
        name?: string;
        missing?: boolean;
        groups?: unknown;
      }>;
    };
    error?: { code?: string; info?: string };
  };

  if (groupsData.error) {
    return {
      ok: false,
      error:
        groupsData.error.info ??
        `Erro da API do MediaWiki ao consultar grupos (${groupsData.error.code ?? "unknown"}).`,
      details: groupsData,
    };
  }

  const mwUser = groupsData.query?.users?.[0];
  if (!mwUser || mwUser.missing) {
    return {
      ok: false,
      error: `Usuário "${targetUsername}" não encontrado ao confirmar grupo sysop no MediaWiki.`,
      details: groupsData,
    };
  }

  if (
    !Array.isArray(mwUser.groups) ||
    !mwUser.groups.every((group): group is string => typeof group === "string")
  ) {
    return {
      ok: false,
      error: `Resposta de grupos inválida ou incompleta para "${targetUsername}".`,
      details: groupsData,
    };
  }

  const groups = mwUser.groups;
  if (!groups.includes("sysop")) {
    return {
      ok: false,
      error: `O grupo sysop não consta nos grupos atuais de "${targetUsername}" após a concessão.`,
      details: {
        username: targetUsername,
        groups,
        userrights: rightsData.userrights,
      },
    };
  }

  if (leaseSignal.aborted) {
    throw new DistributedLockLostError();
  }

  return { ok: true };
}

export type MediaWikiUserLookupResult =
  | { status: "found"; userId: number | null }
  | { status: "not_found" }
  | { status: "inconclusive"; error: string };

export async function lookupMediaWikiUser(
  username: string,
  leaseSignal: AbortSignal,
): Promise<MediaWikiUserLookupResult> {
  if (leaseSignal.aborted) {
    throw new DistributedLockLostError();
  }

  const userQueryUrl = new URL(MW_API_URL);
  userQueryUrl.searchParams.set("action", "query");
  userQueryUrl.searchParams.set("list", "users");
  userQueryUrl.searchParams.set("ususers", username);
  userQueryUrl.searchParams.set("format", "json");
  userQueryUrl.searchParams.set("formatversion", "2");

  const requestSignal = createRequestSignal(leaseSignal);

  try {
    const res = await fetch(userQueryUrl.toString(), {
      method: "GET",
      headers: { "User-Agent": USER_AGENT },
      cache: "no-store",
      signal: requestSignal,
    });

    if (leaseSignal.aborted) {
      throw new DistributedLockLostError();
    }

    if (!res.ok) {
      return {
        status: "inconclusive",
        error: `Falha HTTP ${res.status} ao consultar usuário no MediaWiki.`,
      };
    }

    const parsed = await parseMediaWikiJsonResponse(
      res,
      "consultar existência de conta no MediaWiki",
    );

    if (leaseSignal.aborted) {
      throw new DistributedLockLostError();
    }

    if (!parsed.ok) {
      const isReadTimeout =
        requestSignal.aborted && isTimeoutOrAbortError(requestSignal.reason);

      return {
        status: "inconclusive",
        error: isReadTimeout
          ? `Tempo limite esgotado ao ler resposta ao consultar usuário "${username}" no MediaWiki.`
          : parsed.error,
      };
    }

    const data = parsed.data as {
      query?: {
        users?: Array<{
          userid?: unknown;
          missing?: unknown;
          name?: unknown;
        }>;
      };
      error?: { code?: string; info?: string };
    };

    if (data.error) {
      return {
        status: "inconclusive",
        error:
          data.error.info ??
          `Erro da API do MediaWiki (${data.error.code ?? "unknown"}).`,
      };
    }

    const users = data?.query?.users;
    if (!Array.isArray(users) || users.length === 0) {
      return {
        status: "inconclusive",
        error:
          "Resposta do MediaWiki sem entradas válidas em query.users para o usuário consultado.",
      };
    }

    const mwUser = users[0];
    if (!mwUser || typeof mwUser !== "object") {
      return {
        status: "inconclusive",
        error: "Entrada inválida em query.users[0] na resposta do MediaWiki.",
      };
    }

    if (mwUser.missing === true) {
      return { status: "not_found" };
    }

    const rawUserId = mwUser.userid;
    const userId =
      typeof rawUserId === "number" &&
      Number.isSafeInteger(rawUserId) &&
      rawUserId > 0
        ? rawUserId
        : null;

    const hasValidName =
      typeof mwUser.name === "string" && mwUser.name.trim().length > 0;

    if (userId === null && !hasValidName) {
      return {
        status: "inconclusive",
        error:
          "Entrada de usuário incompleta na resposta do MediaWiki (sem userid válido, nome ou marcador missing: true).",
      };
    }

    if (leaseSignal.aborted) {
      throw new DistributedLockLostError();
    }

    return { status: "found", userId };
  } catch (err) {
    if (leaseSignal.aborted) {
      throw new DistributedLockLostError();
    }

    const isTimeout = isTimeoutOrAbortError(err);

    return {
      status: "inconclusive",
      error: isTimeout
        ? `Tempo limite esgotado ao consultar usuário "${username}" no MediaWiki.`
        : err instanceof Error
          ? err.message
          : String(err),
    };
  }
}

export async function hasSysopGroupInMediaWiki(
  username: string,
  leaseSignal: AbortSignal,
): Promise<HasSysopGroupResult> {
  if (leaseSignal.aborted) {
    throw new DistributedLockLostError();
  }

  const url = new URL(MW_API_URL);
  url.searchParams.set("action", "query");
  url.searchParams.set("list", "users");
  url.searchParams.set("ususers", username);
  url.searchParams.set("usprop", "groups");
  url.searchParams.set("format", "json");
  url.searchParams.set("formatversion", "2");

  const requestSignal = createRequestSignal(leaseSignal);

  try {
    const res = await fetch(url.toString(), {
      method: "GET",
      headers: { "User-Agent": USER_AGENT },
      cache: "no-store",
      signal: requestSignal,
    });

    if (leaseSignal.aborted) {
      throw new DistributedLockLostError();
    }

    if (!res.ok) {
      return {
        ok: false,
        inconclusive: true,
        error: `Falha ao consultar grupos do usuário no MediaWiki (HTTP ${res.status}).`,
      };
    }

    const parsed = await parseMediaWikiJsonResponse(
      res,
      "consultar grupos do usuário no MediaWiki",
    );

    if (leaseSignal.aborted) {
      throw new DistributedLockLostError();
    }

    if (!parsed.ok) {
      const isReadTimeout =
        requestSignal.aborted && isTimeoutOrAbortError(requestSignal.reason);

      return {
        ok: false,
        inconclusive: true,
        error: isReadTimeout
          ? `Tempo limite esgotado ao ler grupos do usuário "${username}" no MediaWiki.`
          : parsed.error,
      };
    }

    const data = parsed.data as {
      query?: {
        users?: Array<{
          missing?: boolean;
          groups?: unknown;
        }>;
      };
      error?: {
        code?: string;
        info?: string;
      };
    };

    if (data.error) {
      return {
        ok: false,
        inconclusive: true,
        error:
          data.error.info ??
          `Erro da API do MediaWiki (${data.error.code ?? "unknown"}).`,
      };
    }

    const users = data.query?.users;

    if (!Array.isArray(users) || users.length === 0) {
      return {
        ok: false,
        inconclusive: true,
        error:
          "Resposta do MediaWiki sem entradas válidas em query.users ao consultar grupos.",
      };
    }

    const mwUser = users[0];

    if (!mwUser || typeof mwUser !== "object") {
      return {
        ok: false,
        inconclusive: true,
        error:
          "Entrada inválida em query.users[0] ao consultar grupos no MediaWiki.",
      };
    }

    if (mwUser.missing === true) {
      return {
        ok: false,
        inconclusive: false,
        error: `Usuário "${username}" não encontrado ao verificar grupos no MediaWiki.`,
      };
    }

    if (
      !Array.isArray(mwUser.groups) ||
      !mwUser.groups.every(
        (group): group is string => typeof group === "string",
      )
    ) {
      return {
        ok: false,
        inconclusive: true,
        error: `Resposta de grupos inválida ou incompleta para o usuário "${username}" no MediaWiki.`,
      };
    }

    if (leaseSignal.aborted) {
      throw new DistributedLockLostError();
    }

    return {
      ok: true,
      hasSysop: mwUser.groups.includes("sysop"),
    };
  } catch (err) {
    if (leaseSignal.aborted) {
      throw new DistributedLockLostError();
    }

    const isTimeout = isTimeoutOrAbortError(err);

    return {
      ok: false,
      inconclusive: true,
      error: isTimeout
        ? `Tempo limite esgotado ao consultar grupos do usuário "${username}" no MediaWiki.`
        : `Falha de rede ao consultar grupos do usuário "${username}" no MediaWiki.`,
    };
  }
}
