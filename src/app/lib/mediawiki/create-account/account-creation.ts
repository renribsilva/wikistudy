import "server-only";

import {
  buildCookieHeader,
  extractCookieHeader,
  MW_API_URL,
  parseMediaWikiJsonResponse,
  USER_AGENT,
} from "@/app/lib/mediawiki/auth-account/mw-http";
import {
  loginBureaucratSession,
  verifyMediaWikiCredentials,
} from "@/app/lib/mediawiki/auth-account/mw-auth";
import { decryptMwPassword } from "@/app/lib/mediawiki/auth-account/helpers/mw-pw-crypto";
import {
  findPendingAccountByUserId,
  persistPendingStatusOrThrow,
  type PreparedMwAccount,
  recordPendingStatusBestEffort,
  resolveValidatedPreparedAccount,
  updatePendingAccountUsernameInDb,
} from "@/app/lib/mediawiki/create-account/account-pending";
import {
  grantSysopGroupToColab,
  isExplicitCreationRejection,
  isUsernameAlreadyExistsError,
  lookupMediaWikiUser,
  resolveCanonicalUsername,
} from "@/app/lib/mediawiki/auth-account/mw-bureau";
import { LeaseGuard } from "../classes-types";
import { DistributedLockLostError } from "../lock-lease/classes-types";
import { isTimeoutOrAbortError } from "../auth-account/helpers/mw-http-helpers";
import { createRequestSignal } from "../auth-account/helpers/mw-auth-helpers";
import {
  ensureSysopAndReconcileAccount,
  extractSnapshotFencingToken,
  extractSnapshotMwUserId,
  hasMissingLocalCredentialsSnapshot,
  isStaleCreatingSnapshot,
  normalizeMediaWikiUsernameForComparison,
} from "./helpers/account-creation-helpers";
import { fetchMediaWikiUserIdBestEffort } from "./account-fetch";
import { runWithLease } from "./helpers/account-flow-helpers";
import { MediaWikiAccountCreationResult } from "../auth-account/helpers/classes-types";

export async function executeMediaWikiAccountCreation(
  userId: string,
  lease: LeaseGuard,
  preparedAccount?: PreparedMwAccount,
): Promise<MediaWikiAccountCreationResult> {
  lease.throwIfLostLocally();
  await lease.assertActiveInDb();

  const pendingSnapshot = await runWithLease(
    lease,
    () => findPendingAccountByUserId(userId),
    { confirmDbAfter: true },
  );

  const snapshotFencingToken = extractSnapshotFencingToken(pendingSnapshot);
  const missingLocalCredentials =
    hasMissingLocalCredentialsSnapshot(pendingSnapshot);
  const shouldReconcile =
    Boolean(pendingSnapshot) &&
    (pendingSnapshot?.status === "UNKNOWN" ||
      pendingSnapshot?.status === "CREATED" ||
      isStaleCreatingSnapshot(pendingSnapshot, lease.fencingToken));

  let requestedUsername = "";
  let password = "";

  if (!shouldReconcile) {
    const prepared: PreparedMwAccount = await runWithLease(
      lease,
      () => resolveValidatedPreparedAccount(userId, lease, preparedAccount),
      { confirmDbAfter: true },
    );

    if (prepared.ok === false) {
      await recordPendingStatusBestEffort(
        userId,
        "FAILED",
        lease,
        "prepared_account_invalid",
      );
      return {
        ok: false,
        stage: "login",
        failure: "rejected",
        status: prepared.status,
        error: prepared.error,
      };
    }

    requestedUsername = prepared.username;
    password = prepared.password;
  } else {
    let fallbackUsername: string | undefined;
    if (
      typeof pendingSnapshot?.mwUsername === "string" &&
      pendingSnapshot.mwUsername.trim().length > 0
    ) {
      fallbackUsername = pendingSnapshot.mwUsername.trim();
    }

    try {
      const resolved = await runWithLease(
        lease,
        () => resolveValidatedPreparedAccount(userId, lease, preparedAccount),
        { confirmDbAfter: true },
      );
      if (resolved.ok) {
        requestedUsername = resolved.username;
        password = resolved.password;
      }
    } catch (resolveErr) {
      if (resolveErr instanceof DistributedLockLostError) {
        throw resolveErr;
      }
      console.warn(
        "[MediaWiki] Falha ao resolver credencial local durante reconciliação; prosseguindo com verificação externa:",
        {
          userId,
          fencingToken: lease.fencingToken.toString(),
          error:
            resolveErr instanceof Error
              ? resolveErr.message
              : String(resolveErr),
        },
      );
    }

    const candidateUsernameForLookup = requestedUsername || fallbackUsername;
    void candidateUsernameForLookup;
  }

  if (shouldReconcile && pendingSnapshot) {
    const sourceStatus = String(pendingSnapshot.status ?? "UNKNOWN");
    const priorMwUserId = extractSnapshotMwUserId(pendingSnapshot);
    const persistedUsername =
      typeof pendingSnapshot.mwUsername === "string" &&
      pendingSnapshot.mwUsername.trim().length > 0
        ? pendingSnapshot.mwUsername.trim()
        : undefined;
    const encryptedPendingPassword =
      typeof pendingSnapshot.mwPasswordEncrypted === "string" &&
      pendingSnapshot.mwPasswordEncrypted.trim().length > 0
        ? pendingSnapshot.mwPasswordEncrypted
        : undefined;

    let persistedPassword: string | null = null;
    if (encryptedPendingPassword) {
      try {
        persistedPassword = decryptMwPassword(encryptedPendingPassword);
      } catch (decryptErr) {
        console.warn(
          "[MediaWiki] Falha ao descriptografar senha pendente na reconciliação:",
          {
            userId,
            persistedUsername,
            error:
              decryptErr instanceof Error
                ? decryptErr.message
                : String(decryptErr),
          },
        );
        persistedPassword = null;
      }
    }

    try {
      if (persistedUsername && persistedPassword) {
        const priorAuthCheck = await runWithLease(
          lease,
          () =>
            verifyMediaWikiCredentials(
              persistedUsername,
              persistedPassword!,
              lease.signal,
            ),
          { confirmDbAfter: true },
        );

        if (priorAuthCheck.ok) {
          console.info(
            `[MediaWiki] Conta anterior autenticada a partir de estado ${sourceStatus}; verificando identidade e sysop antes da reconciliação:`,
            {
              userId,
              username: persistedUsername,
              priorMwUserId,
              fencingToken: lease.fencingToken.toString(),
              snapshotFencingToken: snapshotFencingToken?.toString() ?? null,
            },
          );

          const reconciliation = await ensureSysopAndReconcileAccount({
            userId,
            username: persistedUsername,
            password: persistedPassword,
            expectedMwUserId: priorMwUserId,
            lease,
            logContext: `priorAuthCheck:${sourceStatus}`,
          });

          if (reconciliation.ok === false) {
            return {
              ok: false,
              stage: "login",
              failure: "rejected",
              status: reconciliation.status,
              error: reconciliation.error,
            };
          }

          const mwUserId =
            reconciliation.account?.mwUserId ??
            priorMwUserId ??
            (await fetchMediaWikiUserIdBestEffort(
              persistedUsername,
              lease,
              "executeMediaWikiAccountCreation:priorAuthCheck",
            ));

          return {
            ok: true,
            authenticatedUsername: persistedUsername,
            account: {
              username: persistedUsername,
              password: persistedPassword,
              mwUserId,
              alreadyVerified: true,
              recovered: true,
            },
          };
        }
      }

      if (requestedUsername && password) {
        const currentAuthCheck = await runWithLease(
          lease,
          () =>
            verifyMediaWikiCredentials(
              requestedUsername,
              password,
              lease.signal,
            ),
          { confirmDbAfter: true },
        );

        if (currentAuthCheck.ok) {
          console.info(
            `[MediaWiki] Conta da preparação atual autenticada a partir de estado ${sourceStatus}; verificando identidade e sysop antes da reconciliação:`,
            {
              userId,
              username: requestedUsername,
              priorMwUserId,
              fencingToken: lease.fencingToken.toString(),
              snapshotFencingToken: snapshotFencingToken?.toString() ?? null,
            },
          );

          const reconciliation = await ensureSysopAndReconcileAccount({
            userId,
            username: requestedUsername,
            password,
            expectedMwUserId: priorMwUserId,
            lease,
            logContext: `currentAuthCheck:${sourceStatus}`,
          });

          if (reconciliation.ok === false) {
            return {
              ok: false,
              stage: "login",
              failure: "rejected",
              status: reconciliation.status,
              error: reconciliation.error,
            };
          }

          const mwUserId =
            reconciliation.account?.mwUserId ??
            priorMwUserId ??
            (await fetchMediaWikiUserIdBestEffort(
              requestedUsername,
              lease,
              "executeMediaWikiAccountCreation:currentAuthCheck",
            ));

          return {
            ok: true,
            authenticatedUsername: requestedUsername,
            account: {
              username: requestedUsername,
              password,
              mwUserId,
              alreadyVerified: true,
              recovered: true,
            },
          };
        }
      }

      const candidates = Array.from(
        new Set(
          [persistedUsername, requestedUsername].filter(
            (v): v is string => typeof v === "string" && v.trim().length > 0,
          ),
        ),
      );

      const normalizedPersistedUsername = persistedUsername
        ? normalizeMediaWikiUsernameForComparison(persistedUsername)
        : "";

      for (const candidate of candidates) {
        const lookup = await runWithLease(
          lease,
          () => lookupMediaWikiUser(candidate, lease.signal),
          { confirmDbAfter: true },
        );

        if (lookup.status === "inconclusive") {
          console.warn(
            "[MediaWiki] Consulta de existência inconclusiva durante reconciliação; bloqueando nova criação:",
            {
              userId,
              candidate,
              sourceStatus,
              reason: lookup.error,
              fencingToken: lease.fencingToken.toString(),
            },
          );

          return {
            ok: false,
            stage: "login",
            failure: "transport",
            status: 502,
            error:
              "Não foi possível confirmar se a conta já existe no MediaWiki antes de prosseguir com a criação.",
          };
        }

        if (lookup.status === "found") {
          const mwUserId = lookup.userId;
          const normalizedCandidate =
            normalizeMediaWikiUsernameForComparison(candidate);
          const isPriorOperationUser =
            (Boolean(normalizedPersistedUsername) &&
              normalizedCandidate === normalizedPersistedUsername) ||
            (priorMwUserId !== null &&
              mwUserId !== null &&
              mwUserId === priorMwUserId);

          if (isPriorOperationUser && sourceStatus === "CREATED") {
            lease.throwIfLostLocally();
            await lease.assertActiveInDb();
            await persistPendingStatusOrThrow(userId, "CREATED", lease);
          }

          console.warn(
            "[MediaWiki] Conta encontrada no MediaWiki sem credencial correspondente autenticável; bloqueando criação duplicada:",
            {
              userId,
              candidate,
              normalizedCandidate,
              mwUserId,
              priorMwUserId,
              sourceStatus,
              missingLocalCredentials,
              hasPersistedPassword: Boolean(persistedPassword),
              fencingToken: lease.fencingToken.toString(),
              snapshotFencingToken: snapshotFencingToken?.toString() ?? null,
            },
          );

          return {
            ok: false,
            stage: "login",
            failure: "rejected",
            status: 409,
            error: isPriorOperationUser
              ? "A conta já existe no MediaWiki a partir de tentativa anterior, mas não há credencial válida daquela tentativa para concluir a vinculação."
              : `O nome de usuário "${candidate}" já existe no MediaWiki e não pode ser reivindicado sem credencial válida.`,
          };
        }
      }

      if (!password) {
        return {
          ok: false,
          stage: "login",
          failure: "rejected",
          status: 500,
          error:
            "Falha ao recuperar credenciais locais para concluir a reconciliação da conta MediaWiki.",
        };
      }
    } finally {
      persistedPassword = null;
    }
  }

  const cookieJar = new Map<string, string>();

  const authSession = await runWithLease(
    lease,
    () => loginBureaucratSession(cookieJar, lease.signal),
    { confirmDbAfter: true },
  );

  if (authSession.ok === false) {
    if (authSession.status === 500) {
      await recordPendingStatusBestEffort(
        userId,
        "FAILED",
        lease,
        "bureaucrat_env_missing",
      );
    }
    return {
      ok: false,
      stage: "login",
      failure: "rejected",
      status: authSession.status,
      error: authSession.error,
    };
  }

  const authedCookieHeader = buildCookieHeader(cookieJar);

  const tokenUrl = new URL(MW_API_URL);
  tokenUrl.searchParams.set("action", "query");
  tokenUrl.searchParams.set("meta", "tokens");
  tokenUrl.searchParams.set("type", "createaccount");
  tokenUrl.searchParams.set("format", "json");
  tokenUrl.searchParams.set("formatversion", "2");

  lease.throwIfLostLocally();

  let tokenRes: Response;
  try {
    tokenRes = await fetch(tokenUrl.toString(), {
      method: "GET",
      headers: {
        "User-Agent": USER_AGENT,
        ...(authedCookieHeader ? { Cookie: authedCookieHeader } : {}),
      },
      cache: "no-store",
      signal: createRequestSignal(lease.signal),
    });
  } catch (fetchErr) {
    if (lease.signal.aborted) {
      throw new DistributedLockLostError();
    }
    lease.throwIfLostLocally();
    const isTimeout = isTimeoutOrAbortError(fetchErr);
    return {
      ok: false,
      stage: "token",
      failure: isTimeout ? "timeout" : "transport",
      status: isTimeout ? 504 : 502,
      error: isTimeout
        ? "Tempo limite esgotado ao obter token no MediaWiki."
        : "Falha de rede ao comunicar com o MediaWiki para obter token.",
    };
  }

  lease.throwIfLostLocally();
  extractCookieHeader(tokenRes, cookieJar);

  if (!tokenRes.ok) {
    return {
      ok: false,
      stage: "token",
      failure: "http",
      status: tokenRes.status,
      error: `Falha ao obter token no MediaWiki (HTTP ${tokenRes.status}).`,
    };
  }

  const parsedToken = await runWithLease(
    lease,
    () =>
      parseMediaWikiJsonResponse(tokenRes, "obter token de criação de conta"),
    { confirmDbAfter: true },
  );

  if (!parsedToken.ok) {
    return {
      ok: false,
      stage: "token",
      failure: "transport",
      status: 502,
      error: parsedToken.error,
    };
  }

  const tokenData = parsedToken.data as {
    query?: { tokens?: { createaccounttoken?: string } };
  };

  const createToken: string | undefined =
    tokenData?.query?.tokens?.createaccounttoken;

  if (!createToken) {
    console.warn("[MediaWiki] createaccounttoken ausente na resposta da API", {
      userId,
      username: requestedUsername,
    });
    await recordPendingStatusBestEffort(
      userId,
      "FAILED",
      lease,
      "missing_createaccounttoken",
    );
    return {
      ok: false,
      stage: "token",
      failure: "missing-token",
      status: 400,
      error: "Não foi possível obter token de criação de conta.",
    };
  }

  lease.throwIfLostLocally();
  await lease.assertActiveInDb();
  await persistPendingStatusOrThrow(userId, "CREATING", lease);

  const createReturnUrl =
    process.env.MEDIAWIKI_URL?.trim() || "https://servidor.tailf574d3.ts.net";

  const formBody = new URLSearchParams({
    action: "createaccount",
    username: requestedUsername,
    password,
    retype: password,
    createtoken: createToken,
    createreturnurl: createReturnUrl,
    format: "json",
    formatversion: "2",
  });

  const currentCookieHeader = buildCookieHeader(cookieJar);

  lease.throwIfLostLocally();

  let createRes: Response;
  try {
    createRes = await fetch(MW_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": USER_AGENT,
        ...(currentCookieHeader ? { Cookie: currentCookieHeader } : {}),
      },
      body: formBody.toString(),
      cache: "no-store",
      signal: createRequestSignal(lease.signal),
    });
  } catch (fetchErr) {
    if (lease.signal.aborted) {
      await recordPendingStatusBestEffort(
        userId,
        "UNKNOWN",
        lease,
        "createaccount_fetch_aborted",
      );
      throw new DistributedLockLostError();
    }
    lease.throwIfLostLocally();
    await recordPendingStatusBestEffort(
      userId,
      "UNKNOWN",
      lease,
      "createaccount_fetch_error",
    );
    const isTimeout = isTimeoutOrAbortError(fetchErr);
    if (isTimeout) {
      console.warn(
        "[MediaWiki] Timeout ambíguo em action=createaccount; estado marcado como UNKNOWN e credencial preservada:",
        {
          userId,
          username: requestedUsername,
          fencingToken: lease.fencingToken.toString(),
        },
      );
    }
    return {
      ok: false,
      stage: "login",
      failure: isTimeout ? "timeout" : "transport",
      status: isTimeout ? 504 : 502,
      error: isTimeout
        ? "Tempo limite esgotado ao criar conta no MediaWiki. A credencial pendente foi mantida para nova tentativa."
        : "Falha de rede ao comunicar com o MediaWiki na criação da conta.",
    };
  }

  if (lease.signal.aborted) {
    await recordPendingStatusBestEffort(
      userId,
      "UNKNOWN",
      lease,
      "createaccount_after_fetch_aborted",
    );
    throw new DistributedLockLostError();
  }
  lease.throwIfLostLocally();
  extractCookieHeader(createRes, cookieJar);

  if (!createRes.ok) {
    const isPreExecutionRejection =
      createRes.status === 400 ||
      createRes.status === 401 ||
      createRes.status === 403 ||
      createRes.status === 404 ||
      createRes.status === 405;

    if (isPreExecutionRejection) {
      await recordPendingStatusBestEffort(
        userId,
        "FAILED",
        lease,
        `createaccount_http_${createRes.status}`,
      );
      return {
        ok: false,
        stage: "login",
        failure: "http",
        status: createRes.status,
        error: `Criação de conta rejeitada pelo MediaWiki (HTTP ${createRes.status}).`,
      };
    }

    await recordPendingStatusBestEffort(
      userId,
      "UNKNOWN",
      lease,
      `createaccount_http_${createRes.status}`,
    );
    return {
      ok: false,
      stage: "login",
      failure: "http",
      status: createRes.status,
      error: `Falha ao criar conta no MediaWiki (HTTP ${createRes.status}).`,
    };
  }

  let parsedCreate: Awaited<ReturnType<typeof parseMediaWikiJsonResponse>>;
  try {
    parsedCreate = await parseMediaWikiJsonResponse(
      createRes,
      "criar conta na wiki",
    );
  } catch (err) {
    await recordPendingStatusBestEffort(
      userId,
      "UNKNOWN",
      lease,
      "createaccount_parse_failed",
    );

    if (lease.signal.aborted) {
      throw new DistributedLockLostError();
    }

    lease.throwIfLostLocally();

    console.error(
      "[MediaWiki] Falha ao interpretar resposta de createaccount; resultado considerado ambíguo:",
      {
        userId,
        username: requestedUsername,
        fencingToken: lease.fencingToken.toString(),
        err,
      },
    );

    return {
      ok: false,
      stage: "login",
      failure: "transport",
      status: 502,
      error:
        "Não foi possível confirmar o resultado da criação da conta no MediaWiki. A operação será reconciliada na próxima tentativa.",
    };
  }

  if (lease.signal.aborted) {
    await recordPendingStatusBestEffort(
      userId,
      "UNKNOWN",
      lease,
      "createaccount_parse_aborted",
    );
    throw new DistributedLockLostError();
  }
  lease.throwIfLostLocally();
  await lease.assertActiveInDb();

  if (!parsedCreate.ok) {
    await recordPendingStatusBestEffort(
      userId,
      "UNKNOWN",
      lease,
      "createaccount_parse_failed",
    );
    return {
      ok: false,
      stage: "login",
      failure: "transport",
      status: 502,
      error: parsedCreate.error,
    };
  }

  const createData = parsedCreate.data as {
    createaccount?: {
      status?: string;
      message?: string;
      messagecode?: string;
      code?: string;
      username?: string;
      userid?: number | null;
    };
  };

  const status = createData?.createaccount?.status;
  const resolvedUsername = resolveCanonicalUsername(
    createData?.createaccount?.username,
    requestedUsername,
  );

  if (status === "UI" || status === "REDIRECT") {
    const reason =
      status === "UI"
        ? "createaccount_requires_ui"
        : "createaccount_requires_redirect";

    await recordPendingStatusBestEffort(userId, "FAILED", lease, reason);

    return {
      ok: false,
      stage: "login",
      failure: "rejected",
      status: 422,
      error:
        status === "UI"
          ? "A criação de conta no MediaWiki exige etapas adicionais de interface (UI) não suportadas neste fluxo."
          : "A criação de conta no MediaWiki exige redirecionamento externo (REDIRECT) não suportado neste fluxo.",
    };
  }

  if (status === "PASS") {
    lease.throwIfLostLocally();
    await lease.assertActiveInDb();
    await updatePendingAccountUsernameInDb(userId, resolvedUsername, lease);

    lease.throwIfLostLocally();
    await lease.assertActiveInDb();
    await persistPendingStatusOrThrow(userId, "CREATED", lease);

    const apiUserId =
      typeof createData?.createaccount?.userid === "number"
        ? createData.createaccount.userid
        : null;

    const mwUserId =
      apiUserId ??
      (await fetchMediaWikiUserIdBestEffort(
        resolvedUsername,
        lease,
        "executeMediaWikiAccountCreation",
      ));

    const sysopGrant = await runWithLease(
      lease,
      () => grantSysopGroupToColab(resolvedUsername, cookieJar, lease.signal),
      { confirmDbBefore: true, confirmDbAfter: true },
    );

    if (sysopGrant.ok === false) {
      return {
        ok: false,
        stage: "login",
        failure: "rejected",
        status: 502,
        error: sysopGrant.error,
      };
    }

    lease.throwIfLostLocally();
    await lease.assertActiveInDb();
    return {
      ok: true,
      authenticatedUsername: resolvedUsername,
      account: {
        username: resolvedUsername,
        password,
        mwUserId,
      },
    };
  }

  if (isUsernameAlreadyExistsError(createData?.createaccount)) {
    const verified = await runWithLease(
      lease,
      () =>
        verifyMediaWikiCredentials(resolvedUsername, password, lease.signal),
      { confirmDbAfter: true },
    );

    if (verified.ok) {
      const reconciliation = await ensureSysopAndReconcileAccount({
        userId,
        username: resolvedUsername,
        password,
        lease,
        logContext: "usernameAlreadyExists:verified",
      });

      if (reconciliation.ok === false) {
        return {
          ok: false,
          stage: "login",
          failure: "rejected",
          status: reconciliation.status,
          error: reconciliation.error,
        };
      }

      const mwUserId =
        reconciliation.account?.mwUserId ??
        (await fetchMediaWikiUserIdBestEffort(
          resolvedUsername,
          lease,
          "executeMediaWikiAccountCreation:usernameAlreadyExists",
        ));

      return {
        ok: true,
        authenticatedUsername: resolvedUsername,
        account: {
          username: resolvedUsername,
          password,
          mwUserId,
          alreadyVerified: true,
          recovered: true,
        },
      };
    }

    const latestPending = await runWithLease(
      lease,
      () => findPendingAccountByUserId(userId),
      { confirmDbAfter: true },
    );

    const isPriorAttemptUsername =
      typeof latestPending?.mwUsername === "string" &&
      normalizeMediaWikiUsernameForComparison(latestPending.mwUsername) ===
        normalizeMediaWikiUsernameForComparison(resolvedUsername);

    if (isPriorAttemptUsername) {
      await recordPendingStatusBestEffort(
        userId,
        "UNKNOWN",
        lease,
        "prior_attempt_username_conflict_unverified",
      );
      return {
        ok: false,
        stage: "login",
        failure: "rejected",
        status: 409,
        error: `O nome de usuário "${resolvedUsername}" já existe no MediaWiki a partir de tentativa anterior, mas a credencial atual não corresponde à conta.`,
      };
    }

    await recordPendingStatusBestEffort(
      userId,
      "FAILED",
      lease,
      "username_already_exists_unverified",
    );
    return {
      ok: false,
      stage: "login",
      failure: "rejected",
      status: 409,
      error: `O nome de usuário "${resolvedUsername}" já está em uso no MediaWiki.`,
    };
  }

  if (isExplicitCreationRejection(createData?.createaccount)) {
    await recordPendingStatusBestEffort(
      userId,
      "FAILED",
      lease,
      "explicit_creation_rejection",
    );
    return {
      ok: false,
      stage: "login",
      failure: "rejected",
      status: 400,
      error:
        createData?.createaccount?.message ??
        "Criação de conta rejeitada pelo MediaWiki.",
    };
  }

  await recordPendingStatusBestEffort(
    userId,
    "UNKNOWN",
    lease,
    "unhandled_createaccount_response",
  );
  return {
    ok: false,
    stage: "login",
    failure: "rejected",
    status: 502,
    error:
      createData?.createaccount?.message ??
      "Resposta inesperada do MediaWiki ao criar conta.",
  };
}
