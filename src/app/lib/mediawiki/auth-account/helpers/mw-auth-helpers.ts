import "server-only";
import { MW_REQUEST_TIMEOUT_MS } from "../../times";
import { DistributedLockLostError } from "../../lock-lease/classes-types";
import {
  buildCookieHeader,
  extractCookieHeader,
  MW_API_URL,
  parseMediaWikiJsonResponse,
  USER_AGENT,
} from "../mw-http";
import { isTimeoutOrAbortError } from "./mw-http-helpers";
import { sql } from "drizzle-orm";
import { db } from "@/app/lib/database/db";
import { mediawikiAccountAttempts as t } from "@/app/lib/database/schema";

const LEASE_ABORT_ERROR_MESSAGE =
  "Operação cancelada porque o bloqueio de criação foi perdido ou expirado.";

type AuthenticateMediaWikiAccountParams = {
  username: string;
  password: string;
  cookieJar: Map<string, string>;
  externalSignal?: AbortSignal;
  timeoutMs?: number;
};

type ParseMediaWikiJsonResult = Awaited<
  ReturnType<typeof parseMediaWikiJsonResponse>
>;

type MediaWikiParseFailureKind = Extract<
  ParseMediaWikiJsonResult,
  { ok: false }
>["failure"];

type MediaWikiAuthenticationResult =
  | {
      ok: true;
      authenticatedUsername: string;
    }
  | {
      ok: false;
      stage: "token" | "login";
      failure: "timeout" | "transport" | "http" | "missing-token" | "rejected";
      error: string;
      status?: number;
      details?: unknown;
      signal?: AbortSignal;
      context?: string;
      parseFailureKind?: MediaWikiParseFailureKind;
      result?: string;
      reason?: string;
      message?: string;
    };

export function createCombinedSignal(
  timeoutMs: number,
  externalSignal?: AbortSignal,
  fallbackReason: unknown = new Error(LEASE_ABORT_ERROR_MESSAGE),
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
      controller.abort(externalSignal.reason ?? fallbackReason);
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

export function createRequestSignal(leaseSignal: AbortSignal): AbortSignal {
  return createCombinedSignal(
    MW_REQUEST_TIMEOUT_MS,
    leaseSignal,
    new DistributedLockLostError(),
  );
}

export async function authenticateMediaWikiAccount(
  params: AuthenticateMediaWikiAccountParams,
): Promise<MediaWikiAuthenticationResult> {
  const {
    username,
    password,
    cookieJar,
    externalSignal,
    timeoutMs = MW_REQUEST_TIMEOUT_MS,
  } = params;

  if (externalSignal?.aborted) {
    throw new DistributedLockLostError();
  }

  const tokenUrl = new URL(MW_API_URL);
  tokenUrl.searchParams.set("action", "query");
  tokenUrl.searchParams.set("meta", "tokens");
  tokenUrl.searchParams.set("type", "login");
  tokenUrl.searchParams.set("format", "json");
  tokenUrl.searchParams.set("formatversion", "2");

  // Primeira requisição: obtenção do token.
  const tokenSignal = createCombinedSignal(timeoutMs, externalSignal);
  const tokenContext = "obter token de login";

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

    const timedOut =
      tokenSignal.aborted && isTimeoutOrAbortError(tokenSignal.reason ?? err);

    return {
      ok: false,
      stage: "token",
      failure: timedOut ? "timeout" : "transport",
      error: timedOut
        ? "Tempo limite esgotado ao obter token de login."
        : "Falha de comunicação ao obter token de login.",
      signal: tokenSignal,
      context: tokenContext,
    };
  }

  if (externalSignal?.aborted) {
    throw new DistributedLockLostError();
  }

  extractCookieHeader(tokenRes, cookieJar);

  if (!tokenRes.ok) {
    return {
      ok: false,
      stage: "token",
      failure: "http",
      status: tokenRes.status,
      error: `Falha ao obter token de login (HTTP ${tokenRes.status}).`,
    };
  }

  const parsedToken = await parseMediaWikiJsonResponse(tokenRes, tokenContext);

  if (externalSignal?.aborted) {
    throw new DistributedLockLostError();
  }

  if (parsedToken.ok === false) {
    const timedOut =
      tokenSignal.aborted && isTimeoutOrAbortError(tokenSignal.reason);

    return {
      ok: false,
      stage: "token",
      failure: timedOut ? "timeout" : "transport",
      error: timedOut
        ? "Tempo limite esgotado ao ler token de login."
        : parsedToken.error,
      signal: tokenSignal,
      context: tokenContext,
      parseFailureKind: parsedToken.failure,
    };
  }

  const tokenData = parsedToken.data as {
    query?: { tokens?: { logintoken?: string } };
  };

  const loginToken = tokenData.query?.tokens?.logintoken;

  if (!loginToken) {
    return {
      ok: false,
      stage: "token",
      failure: "missing-token",
      error: "Não foi possível obter logintoken.",
      details: tokenData,
    };
  }

  if (externalSignal?.aborted) {
    throw new DistributedLockLostError();
  }

  const loginBody = new URLSearchParams({
    action: "clientlogin",
    username,
    password,
    logintoken: loginToken,
    loginreturnurl: MW_API_URL,
    format: "json",
    formatversion: "2",
  });

  // Segunda requisição: autenticação via clientlogin.
  const cookieHeaderBeforeLogin = buildCookieHeader(cookieJar);
  const loginSignal = createCombinedSignal(timeoutMs, externalSignal);
  const loginContext = "autenticar no MediaWiki (clientlogin)";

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
  } catch (err) {
    if (externalSignal?.aborted) {
      throw new DistributedLockLostError();
    }

    const timedOut =
      loginSignal.aborted && isTimeoutOrAbortError(loginSignal.reason ?? err);

    return {
      ok: false,
      stage: "login",
      failure: timedOut ? "timeout" : "transport",
      error: timedOut
        ? "Tempo limite esgotado ao autenticar no MediaWiki."
        : "Falha de comunicação durante a autenticação no MediaWiki.",
      signal: loginSignal,
      context: loginContext,
    };
  }

  if (externalSignal?.aborted) {
    throw new DistributedLockLostError();
  }

  extractCookieHeader(loginRes, cookieJar);

  if (!loginRes.ok) {
    return {
      ok: false,
      stage: "login",
      failure: "http",
      status: loginRes.status,
      error: `Falha na requisição de autenticação (HTTP ${loginRes.status}).`,
    };
  }

  const parsedLogin = await parseMediaWikiJsonResponse(loginRes, loginContext);

  if (externalSignal?.aborted) {
    throw new DistributedLockLostError();
  }

  if (parsedLogin.ok === false) {
    const timedOut =
      loginSignal.aborted && isTimeoutOrAbortError(loginSignal.reason);

    return {
      ok: false,
      stage: "login",
      failure: timedOut ? "timeout" : "transport",
      error: timedOut
        ? "Tempo limite esgotado ao ler resposta de autenticação."
        : parsedLogin.error,
      signal: loginSignal,
      context: loginContext,
      parseFailureKind: parsedLogin.failure,
    };
  }

  type ClientLoginResponse = {
    clientlogin?: {
      status?: "PASS" | "UI" | "CONTINUE" | "FAIL" | string;
      username?: string;
      message?: string;
      messagecode?: string;
      requests?: Array<{
        id?: string;
        metadata?: Record<string, unknown>;
      }>;
    };
  };

  const loginData = parsedLogin.data as ClientLoginResponse;
  const clientLogin = loginData.clientlogin;
  const status = clientLogin?.status;

  if (status === "UI" || status === "CONTINUE") {
    return {
      ok: false,
      stage: "login",
      failure: "rejected",
      error:
        clientLogin?.message ??
        `Autenticação exige etapa adicional no MediaWiki (status: ${status}, por exemplo 2FA/verificação interativa).`,
      details: loginData,
      result: status,
      reason: clientLogin?.messagecode ?? status,
      message: clientLogin?.message,
    };
  }

  if (status !== "PASS") {
    return {
      ok: false,
      stage: "login",
      failure: "rejected",
      error:
        clientLogin?.message ??
        `Autenticação não confirmada (status: ${status ?? "desconhecido"}).`,
      details: loginData,
      result: status,
      reason: clientLogin?.messagecode,
      message: clientLogin?.message,
    };
  }

  const authenticatedUsername = clientLogin?.username?.trim();

  if (!authenticatedUsername) {
    return {
      ok: false,
      stage: "login",
      failure: "rejected",
      error:
        "A resposta de autenticação do MediaWiki (clientlogin) não incluiu o nome de usuário (username).",
      details: loginData,
      result: status,
      reason: clientLogin?.messagecode,
      message: clientLogin?.message,
    };
  }

  if (externalSignal?.aborted) {
    throw new DistributedLockLostError();
  }

  return {
    ok: true,
    authenticatedUsername,
  };
}

const MAX_ATTEMPTS = 10;

export async function consumeAttempt(userId: string): Promise<boolean> {
  const expired = sql`${t.windowStart} <= now() - interval '1 hour'`;

  const [row] = await db
    .insert(t)
    .values({ userId })
    .onConflictDoUpdate({
      target: t.userId,
      set: {
        attempts: sql`CASE WHEN ${expired} THEN 1 ELSE ${t.attempts} + 1 END`,
        windowStart: sql`CASE WHEN ${expired} THEN now() ELSE ${t.windowStart} END`,
      },
    })
    .returning({ attempts: t.attempts });

  return row.attempts <= MAX_ATTEMPTS;
}
