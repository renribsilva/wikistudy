// Verifica se as credenciais do MediaWiki estão operacionais.
import "server-only";

import { DistributedLockLostError } from "../lock-lease/classes-types";
import { authenticateMediaWikiAccount } from "./helpers/mw-auth-helpers";
import { normalizeMediaWikiUsernameForComparison } from "../create-account/helpers/account-creation-helpers";
import { MediaWikiAuthenticationResult } from "./helpers/classes-types";

export async function loginBureaucratSession(
  cookieJar: Map<string, string>,
  leaseSignal: AbortSignal,
): Promise<MediaWikiAuthenticationResult> {
  if (leaseSignal.aborted) {
    throw new DistributedLockLostError();
  }

  const bureaucratUsername = process.env.MW_BUREAUCRAT_USERNAME;
  const bureaucratPassword = process.env.MW_BUREAUCRAT_PASSWORD;

  if (!bureaucratUsername || !bureaucratPassword) {
    return {
      ok: false,
      stage: "token",
      failure: "rejected",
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
    return result;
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
      stage: "login",
      failure: "rejected",
      status: 401,
      error:
        "A sessão autenticada no MediaWiki não corresponde à conta de burocrata esperada.",
    };
  }

  if (leaseSignal.aborted) {
    throw new DistributedLockLostError();
  }

  return result;
}

export async function verifyMediaWikiCredentials(
  username: string,
  password: string,
  externalSignal?: AbortSignal,
): Promise<MediaWikiAuthenticationResult> {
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
    return result;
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
      stage: "login",
      failure: "rejected",
      status: 401,
      error:
        "A sessão autenticada no MediaWiki não corresponde ao usuário esperado.",
    };
  }

  if (externalSignal?.aborted) {
    throw new DistributedLockLostError();
  }

  console.info("[MediaWiki] Autenticação confirmada:", username);

  return result;
}
