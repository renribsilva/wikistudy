// Verifica se as credenciais do MediaWiki estão operacionais.
import "server-only";

import { MwLoginResult } from "./classes-types";
import { DistributedLockLostError } from "../lock-lease/classes-types";
import { authenticateMediaWikiAccount } from "./helpers/mw-auth-helpers";
import { normalizeMediaWikiUsernameForComparison } from "../create-account/helpers/account-creation-helpers";
import { isTimeoutOrAbortError } from "./helpers/mw-http-helpers";

export async function loginBureaucratSession(
  cookieJar: Map<string, string>,
  leaseSignal: AbortSignal,
): Promise<
  { ok: true } | { ok: false; status: number; error: string; details?: unknown }
> {
  if (leaseSignal.aborted) {
    throw new DistributedLockLostError();
  }

  const bureaucratUsername = process.env.MW_BUREAUCRAT_USERNAME;
  const bureaucratPassword = process.env.MW_BUREAUCRAT_PASSWORD;

  if (!bureaucratUsername || !bureaucratPassword) {
    return {
      ok: false,
      status: 500,
      error:
        "Credenciais do burocrata (MW_BUREAUCRAT_USERNAME / MW_BUREAUCRAT_PASSWORD) não configuradas.",
    };
  }

  const result = await authenticateMediaWikiAccount({
    username: bureaucratUsername,
    password: bureaucratPassword,
    cookieJar,
    externalSignal: leaseSignal,
  });

  if (leaseSignal.aborted) {
    throw new DistributedLockLostError();
  }

  if (result.ok === false) {
    if (result.failure === "timeout") {
      return {
        ok: false,
        status: 504,
        error:
          result.stage === "token"
            ? "Tempo limite esgotado ao obter token de login do burocrata."
            : "Tempo limite esgotado ao autenticar burocrata no MediaWiki.",
      };
    }

    if (result.failure === "missing-token") {
      return {
        ok: false,
        status: 400,
        error: "Não foi possível obter logintoken para o burocrata.",
        details: result.details,
      };
    }

    if (result.failure === "rejected") {
      return {
        ok: false,
        status: 401,
        error:
          result.reason ??
          result.error ??
          "Falha ao autenticar a conta de burocrata no MediaWiki.",
        details: result.details,
      };
    }

    if (result.failure === "http") {
      return {
        ok: false,
        status: 502,
        error:
          result.stage === "token"
            ? `Falha ao obter token de login do burocrata (HTTP ${result.status ?? 502}).`
            : `Falha no login do burocrata no MediaWiki (HTTP ${result.status ?? 502}).`,
      };
    }

    if (result.parseFailureKind) {
      return {
        ok: false,
        status: 502,
        error: result.error,
      };
    }

    return {
      ok: false,
      status: 502,
      error:
        result.stage === "token"
          ? "Falha de rede ao obter token de login do burocrata."
          : "Falha de rede ao autenticar burocrata no MediaWiki.",
    };
  }

  if (
    normalizeMediaWikiUsernameForComparison(result.authenticatedUsername) !==
    normalizeMediaWikiUsernameForComparison(bureaucratUsername)
  ) {
    console.warn(
      "[MediaWiki] Usuário autenticado na sessão de burocrata diverge do esperado:",
      {
        expectedUsername: bureaucratUsername,
        authenticatedUsername: result.authenticatedUsername,
      },
    );

    return {
      ok: false,
      status: 401,
      error:
        "A sessão autenticada no MediaWiki não corresponde à conta de burocrata esperada.",
    };
  }

  if (leaseSignal.aborted) {
    throw new DistributedLockLostError();
  }

  return { ok: true };
}

export async function verifyMediaWikiCredentials(
  username: string,
  password: string,
  externalSignal?: AbortSignal,
): Promise<MwLoginResult> {
  if (externalSignal?.aborted) {
    throw new DistributedLockLostError();
  }

  const cookieJar = new Map<string, string>();

  const result = await authenticateMediaWikiAccount({
    username,
    password,
    cookieJar,
    externalSignal,
  });

  if (externalSignal?.aborted) {
    throw new DistributedLockLostError();
  }

  if (result.ok === false) {
    if (result.failure === "timeout") {
      return {
        ok: false,
        status: 504,
        error:
          result.stage === "token"
            ? "Tempo limite ao solicitar token de autenticação do MediaWiki."
            : "Tempo limite ao autenticar no MediaWiki.",
        failure: "timeout",
      };
    }

    if (
      result.failure === "transport" &&
      result.parseFailureKind === "transport" &&
      result.signal &&
      result.context
    ) {
      if (externalSignal?.aborted) {
        throw new DistributedLockLostError();
      }

      if (
        result.signal.aborted &&
        isTimeoutOrAbortError(result.signal.reason)
      ) {
        return {
          ok: false,
          status: 504,
          error: `Tempo limite ao ${result.context} no MediaWiki.`,
          failure: "timeout",
        };
      }

      return {
        ok: false,
        status: 502,
        error: `Falha de comunicação ao ${result.context} no MediaWiki.`,
        failure: "transport",
      };
    }

    if (result.failure === "transport" && result.parseFailureKind) {
      return {
        ok: false,
        status: 502,
        error: result.error,
        failure: "transport",
      };
    }

    if (result.failure === "missing-token") {
      return {
        ok: false,
        status: 502,
        error: "O MediaWiki não forneceu o token de autenticação.",
        failure: "missing-token",
      };
    }

    if (result.failure === "http") {
      return {
        ok: false,
        status: 502,
        error:
          result.stage === "token"
            ? `Falha ao obter token de login (HTTP ${result.status ?? 502}).`
            : `Falha na requisição de autenticação (HTTP ${result.status ?? 502}).`,
        failure: "http",
      };
    }

    if (result.failure === "rejected") {
      console.warn("[MediaWiki] Falha na verificação de credenciais:", {
        username,
        result: result.result ?? "UNKNOWN",
        reason: result.reason,
      });

      return {
        ok: false,
        status: 401,
        error:
          result.reason ??
          result.message ??
          result.error ??
          `O MediaWiki não confirmou a autenticação (resultado: ${result.result ?? "desconhecido"}).`,
        failure: "rejected",
      };
    }

    return {
      ok: false,
      status: 502,
      error:
        result.stage === "token"
          ? "Falha de comunicação com o MediaWiki."
          : "Falha de comunicação durante a autenticação no MediaWiki.",
      failure: "transport",
    };
  }

  if (
    normalizeMediaWikiUsernameForComparison(result.authenticatedUsername) !==
    normalizeMediaWikiUsernameForComparison(username)
  ) {
    console.warn("[MediaWiki] Usuário autenticado diverge do esperado:", {
      expectedUsername: username,
      authenticatedUsername: result.authenticatedUsername,
    });

    return {
      ok: false,
      status: 401,
      error:
        "A sessão autenticada no MediaWiki não corresponde ao usuário esperado.",
      failure: "username-mismatch",
    };
  }

  if (externalSignal?.aborted) {
    throw new DistributedLockLostError();
  }

  console.info("[MediaWiki] Autenticação confirmada:", username);

  return { ok: true };
}
