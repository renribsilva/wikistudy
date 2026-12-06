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
import {
  AuthenticateMediaWikiAccountParams,
  MediaWikiAuthenticationResult,
} from "./classes-types";

const LEASE_ABORT_ERROR_MESSAGE =
  "Operação cancelada porque o bloqueio de criação foi perdido ou expirado.";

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

    // Falha no fetch do token: retorna timeout se o sinal indicou tempo
    // esgotado, ou transport para falha de rede/aborto local.
    return {
      ok: false,
      stage: "token",
      failure: timedOut ? "timeout" : "transport",
      error: timedOut
        ? "Tempo limite esgotado ao obter token de login."
        : "Falha de comunicação ao obter token de login.",
      status: timedOut ? 504 : 502,
    };
  }

  if (externalSignal?.aborted) {
    throw new DistributedLockLostError();
  }

  extractCookieHeader(tokenRes, cookieJar);

  if (!tokenRes.ok) {
    // Resposta HTTP não-2xx ao buscar o logintoken.
    return {
      ok: false,
      stage: "token",
      failure: "http",
      error: `Falha ao obter token de login (HTTP ${tokenRes.status}).`,
      status: tokenRes.status,
    };
  }

  const parsedToken = await parseMediaWikiJsonResponse(tokenRes, tokenContext);

  if (externalSignal?.aborted) {
    throw new DistributedLockLostError();
  }

  if (parsedToken.ok === false) {
    const timedOut =
      tokenSignal.aborted && isTimeoutOrAbortError(tokenSignal.reason);

    // Falha ao ler/parsear o JSON do token (ou timeout durante a
    // leitura do corpo).
    return {
      ok: false,
      stage: "token",
      failure: timedOut ? "timeout" : "transport",
      error: timedOut
        ? "Tempo limite esgotado ao ler token de login."
        : "Falha ao ler/parsear o JSON do token.",
      status: timedOut ? 504 : 502,
    };
  }

  const tokenData = parsedToken.data as {
    query?: { tokens?: { logintoken?: string } };
  };

  const loginToken = tokenData.query?.tokens?.logintoken;

  if (!loginToken) {
    // Payload JSON válido, mas sem logintoken na estrutura esperada.
    return {
      ok: false,
      stage: "token",
      failure: "missing-token",
      error: "Payload JSON válido, mas sem logintoken na estrutura esperada.",
      status: 502,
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

    // Falha no fetch do clientlogin: distingue timeout de falha de
    // comunicação/transporte.
    return {
      ok: false,
      stage: "login",
      failure: timedOut ? "timeout" : "transport",
      error: timedOut
        ? "Tempo limite esgotado ao autenticar no MediaWiki."
        : "Falha de comunicação durante a autenticação no MediaWiki.",
      status: timedOut ? 504 : 502,
    };
  }

  if (externalSignal?.aborted) {
    throw new DistributedLockLostError();
  }

  extractCookieHeader(loginRes, cookieJar);

  if (!loginRes.ok) {
    // Resposta HTTP não-2xx na requisição de clientlogin.
    return {
      ok: false,
      stage: "login",
      failure: "http",
      error: `Falha na requisição de autenticação (HTTP ${loginRes.status}).`,
      status: loginRes.status,
    };
  }

  const parsedLogin = await parseMediaWikiJsonResponse(loginRes, loginContext);

  if (externalSignal?.aborted) {
    throw new DistributedLockLostError();
  }

  if (parsedLogin.ok === false) {
    const timedOut =
      loginSignal.aborted && isTimeoutOrAbortError(loginSignal.reason);

    // Falha ao ler/parsear o JSON da resposta de clientlogin
    // (ou timeout na leitura).
    return {
      ok: false,
      stage: "login",
      failure: timedOut ? "timeout" : "transport",
      error: timedOut
        ? "Tempo limite esgotado ao ler resposta de autenticação."
        : "Falha ao ler/parsear o JSON da resposta de clientlogin.",
      status: timedOut ? 504 : 502,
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
    // MediaWiki exige passo interativo adicional (ex.: 2FA/desafio);
    // rejeita login não concluído.
    return {
      ok: false,
      stage: "login",
      failure: "rejected",
      error:
        clientLogin?.message ??
        `Autenticação exige etapa adicional no MediaWiki (status: ${status}, por exemplo 2FA/verificação interativa).`,
      status: 401,
    };
  }

  if (status !== "PASS") {
    // Autenticação falhou ou retornou status diferente de PASS
    // (ex.: FAIL ou ausente).
    return {
      ok: false,
      stage: "login",
      failure: "rejected",
      error:
        clientLogin?.message ??
        `Autenticação não confirmada (status: ${status ?? "desconhecido"}).`,
      status: 401,
    };
  }

  const authenticatedUsername = clientLogin?.username?.trim();

  if (!authenticatedUsername) {
    // Status veio como PASS, mas sem username válido na resposta.
    return {
      ok: false,
      stage: "login",
      failure: "rejected",
      error:
        "A resposta de autenticação do MediaWiki (clientlogin) não incluiu o nome de usuário (username).",
      status: 401,
    };
  }

  if (externalSignal?.aborted) {
    throw new DistributedLockLostError();
  }

  // Autenticação concluída com sucesso e nome de usuário confirmado.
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
