// Orquestra a criação, recuperação e vinculação da conta WikiStudy e MediaWiki.
import "server-only";

import { eq } from "drizzle-orm";
import { db } from "@/app/lib/databases/wikistudy-database/db";
import {
  mediawikiAccountPending,
  mediawikiAccounts,
} from "@/app/lib/databases/wikistudy-database/schema";
import {
  clearPendingMediaWikiAccount,
  persistAccountAndSyncRole,
} from "./account-persistence";
import {
  preparePendingMediaWikiAccount,
  setPendingStatus,
} from "./account-pending";
import { executeMediaWikiAccountCreation } from "./account-creation";
import { fetchMediaWikiUserIdBestEffort } from "./account-fetch";
import { FlowResult, LeaseGuard } from "../classes-types";
import { DistributedLockLostError } from "../lock-lease/classes-types";
import {
  hasCompleteLocalCredentialsSnapshot,
  isCreatingStaleWithLease,
  normalizePositiveMwUserId,
  parseMediawikiCreationStatus,
  recoverAlreadyCreatedPendingAccount,
  runWithLease,
  verifyMediaWikiAccount,
} from "./helpers/account-flow-helpers";
import {
  grantSysopGroupToColab,
  hasSysopGroupInMediaWiki,
  lookupMediaWikiUser,
} from "../auth-account/mw-bureau";
import { loginBureaucratSession } from "../auth-account/mw-auth";
import {
  checkRateLimit,
  formatRetryAfter,
  peekRateLimit,
} from "@/app/lib/rate-limit/rate-limit";

const AUTO_GRANT_SYSOP = false;

/**
 * Limite de contas MediaWiki NOVAS por usuário. Conta só quando uma conta é
 * de fato criada (não recuperações nem autenticações), e é consultado antes
 * de iniciar uma criação.
 */
const DAILY_ACCOUNT_LIMIT = {
  action: "wiki-created-daily",
  scope: "user",
  max: 3,
  windowSeconds: 24 * 60 * 60,
} as const;

type InFlightEntry = {
  fencingToken: bigint;
  promise: Promise<FlowResult>;
};

const inFlightAccountFlows = new Map<string, InFlightEntry>();

async function clearPendingBestEffort(
  userId: string,
  lease: LeaseGuard,
  context: string,
): Promise<void> {
  try {
    await runWithLease(
      lease,
      () => clearPendingMediaWikiAccount(userId, lease),
      { confirmDbBefore: true, confirmDbAfter: true },
    );
    console.info("[MediaWiki] Pendência removida com sucesso.", {
      userId,
      context,
      fencingToken: lease.fencingToken.toString(),
    });
  } catch (err) {
    console.warn(
      "[MediaWiki] Falha ao remover pendência após persistência; conta mantida e pendência deixada para manutenção/recuperação posterior.",
      {
        userId,
        context,
        fencingToken: lease.fencingToken.toString(),
        lockLost: err instanceof DistributedLockLostError,
        error: err instanceof Error ? err.message : String(err),
      },
    );
  }
}

export async function createMediaWikiAccountForUser(
  userId: string,
  lease: LeaseGuard,
): Promise<FlowResult> {
  lease.throwIfLostLocally();

  const activeEntry = inFlightAccountFlows.get(userId);
  if (activeEntry && activeEntry.fencingToken === lease.fencingToken) {
    const result = await activeEntry.promise;
    lease.throwIfLostLocally();
    return result;
  }

  const promise = executeCreateAccountFlow(userId, lease);
  const entry: InFlightEntry = {
    fencingToken: lease.fencingToken,
    promise,
  };

  inFlightAccountFlows.set(userId, entry);

  try {
    return await promise;
  } finally {
    if (inFlightAccountFlows.get(userId) === entry) {
      inFlightAccountFlows.delete(userId);
    }
  }
}

export async function executeCreateAccountFlow(
  userId: string,
  lease: LeaseGuard,
): Promise<FlowResult> {
  try {
    await runWithLease(lease, async () => undefined, { confirmDbBefore: true });

    const existingAccount = await runWithLease(
      lease,
      async () => {
        const [account] = await db
          .select()
          .from(mediawikiAccounts)
          .where(eq(mediawikiAccounts.userId, userId))
          .limit(1);

        return account;
      },
      { confirmDbAfter: true },
    );

    if (existingAccount) {
      console.info("[MediaWiki] Conta existente encontrada:", {
        userId,
        mwUsername: existingAccount.mwUsername,
        fencingToken: lease.fencingToken.toString(),
      });

      const verification = await runWithLease(
        lease,
        () =>
          verifyMediaWikiAccount(
            existingAccount.mwUsername,
            existingAccount.mwPasswordEncrypted,
            {
              encrypted: true,
              signal: lease.signal,
            },
          ),
        { confirmDbAfter: true },
      );

      if (verification.ok === false) {
        return {
          status: verification.status,
          body: {
            ok: false,
            code: "ACCOUNT_VERIFICATION_FAILED",
            error: verification.error,
          },
        };
      }

      if (AUTO_GRANT_SYSOP) {
        const bureaucratCookieJar = new Map<string, string>();
        const bureaucratLogin = await runWithLease(
          lease,
          () => loginBureaucratSession(bureaucratCookieJar, lease.signal),
          { confirmDbBefore: true, confirmDbAfter: true },
        );

        if (bureaucratLogin.ok === false) {
          return {
            status: bureaucratLogin.status,
            body: {
              ok: false,
              code: "BUREAUCRAT_LOGIN_FAILED",
              error: bureaucratLogin.error,
            },
          };
        }

        const initialGroupsCheck = await runWithLease(
          lease,
          () =>
            hasSysopGroupInMediaWiki(existingAccount.mwUsername, lease.signal),
          { confirmDbBefore: true, confirmDbAfter: true },
        );

        if (initialGroupsCheck.ok === false) {
          return {
            status: 502,
            body: {
              ok: false,
              code: "SYSOP_GROUP_CHECK_FAILED",
              error: initialGroupsCheck.error,
            },
          };
        }

        if (!initialGroupsCheck.hasSysop) {
          const sysopGrant = await runWithLease(
            lease,
            () =>
              grantSysopGroupToColab(
                existingAccount.mwUsername,
                bureaucratCookieJar,
                lease.signal,
              ),
            { confirmDbBefore: true, confirmDbAfter: true },
          );

          if (sysopGrant.ok === false) {
            return {
              status: 502,
              body: {
                ok: false,
                code: "SYSOP_GROUP_GRANT_FAILED",
                error: sysopGrant.error,
              },
            };
          }

          const confirmedGroupsCheck = await runWithLease(
            lease,
            () =>
              hasSysopGroupInMediaWiki(
                existingAccount.mwUsername,
                lease.signal,
              ),
            { confirmDbBefore: true, confirmDbAfter: true },
          );

          if (
            confirmedGroupsCheck.ok === false ||
            !confirmedGroupsCheck.hasSysop
          ) {
            return {
              status: 502,
              body: {
                ok: false,
                code: "SYSOP_GROUP_CONFIRMATION_FAILED",
                error:
                  confirmedGroupsCheck.ok === false
                    ? confirmedGroupsCheck.error
                    : "A permissão sysop não foi confirmada nos grupos da conta após a concessão.",
              },
            };
          }
        }
      }

      const existingMwUserId = normalizePositiveMwUserId(
        (existingAccount as { mwUserId?: unknown }).mwUserId,
      );

      let mwUserId: number | null;

      if (existingMwUserId !== null) {
        const lookup = await runWithLease(
          lease,
          () => lookupMediaWikiUser(existingAccount.mwUsername, lease.signal),
          { confirmDbBefore: true, confirmDbAfter: true },
        );

        if (lookup.status === "inconclusive") {
          return {
            status: 502,
            body: {
              ok: false,
              code: "ACCOUNT_USER_ID_LOOKUP_FAILED",
              error:
                "Não foi possível confirmar o identificador da conta existente no MediaWiki.",
            },
          };
        }

        if (lookup.status !== "found" || lookup.userId !== existingMwUserId) {
          return {
            status: 409,
            body: {
              ok: false,
              code: "ACCOUNT_USER_ID_MISMATCH",
              error:
                "O identificador da conta no MediaWiki não corresponde ao registro vinculado na WikiStudy.",
            },
          };
        }

        mwUserId = lookup.userId;
      } else {
        mwUserId = await fetchMediaWikiUserIdBestEffort(
          existingAccount.mwUsername,
          lease,
          `existingAccount:${userId}`,
        );
      }

      // Não envolver em runWithLease: a persistência já valida o lease
      // dentro da transação.Uma verificação posterior ao commit poderia
      // retornar erro de lock perdido mesmo que a conta já tenha sido
      // persistida com sucesso.
      const persisted = await persistAccountAndSyncRole(
        {
          userId,
          mwUsername: existingAccount.mwUsername,
          mwUserId,
        },
        lease,
      );

      if (persisted.ok === false) {
        return {
          status: persisted.status,
          body: {
            ok: false,
            code: "ACCOUNT_PERSIST_FAILED",
            error: persisted.error,
          },
        };
      }

      await clearPendingBestEffort(userId, lease, "existingAccount");

      console.info("[MediaWiki] Conta verificada com sucesso:", {
        mwUsername: existingAccount.mwUsername,
        role: persisted.role,
      });

      return {
        status: 200,
        body: {
          ok: true,
          code: "ACCOUNT_ALREADY_LINKED",
          alreadyExists: true,
          recovered: false,
          authenticated: true,
          username: existingAccount.mwUsername,
          ...(mwUserId !== null ? { mwUserId } : {}),
          role: persisted.role,
          message: "Autenticação no MediaWiki confirmada.",
        },
      };
    }

    const pendingAccount = await runWithLease(
      lease,
      async () => {
        const [pending] = await db
          .select()
          .from(mediawikiAccountPending)
          .where(eq(mediawikiAccountPending.userId, userId))
          .limit(1);

        return pending;
      },
      { confirmDbAfter: true },
    );

    const parsedPendingStatus = pendingAccount
      ? parseMediawikiCreationStatus(pendingAccount.status)
      : null;

    if (pendingAccount && parsedPendingStatus === null) {
      console.error("[MediaWiki] Status de pendência inválido no banco:", {
        userId,
        rawStatus: pendingAccount.status,
      });
      return {
        status: 500,
        body: {
          ok: false,
          code: "INVALID_PENDING_STATUS",
          error: "Estado inconsistente na pendência de conta MediaWiki.",
        },
      };
    }

    const creatingIsStale =
      pendingAccount && parsedPendingStatus === "CREATING"
        ? await runWithLease(
            lease,
            () =>
              isCreatingStaleWithLease(
                userId,
                pendingAccount as Record<string, unknown>,
                lease,
              ),
            { confirmDbBefore: true, confirmDbAfter: true },
          )
        : false;

    const hasCompleteCreatedCredentials =
      hasCompleteLocalCredentialsSnapshot(pendingAccount);

    if (pendingAccount && parsedPendingStatus !== null) {
      switch (parsedPendingStatus) {
        case "CREATING":
          if (!creatingIsStale) {
            return {
              status: 409,
              body: {
                ok: false,
                code: "CREATION_IN_PROGRESS",
                error:
                  "Já existe uma criação de conta MediaWiki em andamento para este usuário.",
              },
            };
          }
          break;

        case "CREATED":
          if (hasCompleteCreatedCredentials) {
            return await recoverAlreadyCreatedPendingAccount(
              userId,
              pendingAccount,
              lease,
            );
          }
          break;

        case "FAILED": {
          console.info(
            "[MediaWiki] Pendência em estado FAILED; redefinindo para PREPARED para nova tentativa:",
            { userId, fencingToken: lease.fencingToken.toString() },
          );
          const resetRes = await runWithLease(
            lease,
            () => setPendingStatus(userId, "PREPARED", lease),
            { confirmDbBefore: true, confirmDbAfter: true },
          );
          if (resetRes.ok === false) {
            return {
              status: 500,
              body: {
                ok: false,
                code: "PENDING_RESET_FAILED",
                error:
                  "Não foi possível reiniciar o estado pendente após falha anterior.",
              },
            };
          }
          break;
        }

        case "UNKNOWN":
        case "PREPARED":
          break;
      }
    }

    const shouldDelegateReconcileToCreation =
      Boolean(pendingAccount) &&
      (parsedPendingStatus === "UNKNOWN" ||
        (parsedPendingStatus === "CREATED" && !hasCompleteCreatedCredentials) ||
        (parsedPendingStatus === "CREATING" && creatingIsStale));

    // Limite diário de contas novas. Não se aplica quando o fluxo apenas
    // reconcilia uma conta que já foi criada na MediaWiki.
    if (!shouldDelegateReconcileToCreation) {
      const dailyLimit = await peekRateLimit({
        ...DAILY_ACCOUNT_LIMIT,
        identifier: userId,
      });

      if (!dailyLimit.allowed) {
        return {
          status: 429,
          body: {
            ok: false,
            code: "DAILY_ACCOUNT_LIMIT",
            error: `Limite de ${DAILY_ACCOUNT_LIMIT.max} contas MediaWiki por dia atingido. Tente novamente em ${formatRetryAfter(dailyLimit.retryAfterSeconds)}.`,
          },
        };
      }
    }

    const prepared = shouldDelegateReconcileToCreation
      ? undefined
      : await runWithLease(
          lease,
          () => preparePendingMediaWikiAccount(userId, lease),
          { confirmDbBefore: true, confirmDbAfter: true },
        );

    if (prepared && prepared.ok === false) {
      return {
        status: prepared.status,
        body: {
          ok: false,
          code: "PENDING_PREPARE_FAILED",
          error: prepared.error,
        },
      };
    }

    const created = await executeMediaWikiAccountCreation(
      userId,
      lease,
      prepared,
    );

    if (created.ok === false) {
      return {
        status: created.status,
        body: {
          ok: false,
          code: "ACCOUNT_CREATION_FAILED",
          error: created.error,
        },
      };
    }

    if (!created.account) {
      return {
        status: 500,
        body: {
          ok: false,
          code: "ACCOUNT_DETAILS_MISSING",
          error:
            "Detalhes da conta não retornados após criação/reconciliação no MediaWiki.",
        },
      };
    }

    const { username, password, alreadyVerified, recovered } = created.account;

    // Conta a criação logo após o sucesso na MediaWiki, antes das etapas
    // seguintes: se alguma delas falhar, a conta já existe e não pode ficar
    // fora da contagem. Recuperações de conta existente não contam.
    if (!recovered) {
      await checkRateLimit({
        ...DAILY_ACCOUNT_LIMIT,
        identifier: userId,
      });
    }
    const resolvedMwUserId =
      normalizePositiveMwUserId(created.account.mwUserId) ??
      (await fetchMediaWikiUserIdBestEffort(
        username,
        lease,
        `executeCreateAccountFlow:${userId}`,
      ));
    const mwUserId = normalizePositiveMwUserId(resolvedMwUserId);

    if (!alreadyVerified) {
      const verification = await runWithLease(
        lease,
        () =>
          verifyMediaWikiAccount(username, password, {
            signal: lease.signal,
            failureMessage:
              "A conta foi criada, mas a autenticação no MediaWiki falhou.",
          }),
        { confirmDbAfter: true },
      );

      if (verification.ok === false) {
        return {
          status: verification.status,
          body: {
            ok: false,
            code: "POST_CREATION_VERIFICATION_FAILED",
            error: verification.error,
          },
        };
      }
    }

    // Não envolver em runWithLease: a persistência já valida o lease dentro
    // da transação. Uma verificação posterior ao commit poderia retornar erro
    // de lock perdido mesmo que a conta já tenha sido persistida com sucesso.
    const persisted = await persistAccountAndSyncRole(
      {
        userId,
        mwUsername: username,
        plainPassword: password,
        mwUserId,
      },
      lease,
    );

    if (persisted.ok === false) {
      return {
        status: persisted.status,
        body: {
          ok: false,
          code: "ACCOUNT_PERSIST_FAILED",
          error: persisted.error,
        },
      };
    }

    await clearPendingBestEffort(userId, lease, "afterCreateOrReconcile");

    console.info("[MediaWiki] Processo concluído com sucesso.");

    const isRecovered = Boolean(recovered);

    return {
      status: 201,
      body: {
        ok: true,
        code: isRecovered ? "ACCOUNT_RECOVERED" : "ACCOUNT_CREATED",
        alreadyExists: false,
        recovered: isRecovered,
        authenticated: true,
        username,
        ...(mwUserId !== null ? { mwUserId } : {}),
        role: persisted.role,
        message: "Conta criada, vinculada e autenticada com sucesso.",
      },
    };
  } catch (err) {
    if (err instanceof DistributedLockLostError) {
      console.warn("[MediaWiki] Fluxo interrompido por perda de lock:", {
        userId,
        fencingToken: lease.fencingToken.toString(),
      });
      return {
        status: 409,
        body: {
          ok: false,
          code: "ACCOUNT_OPERATION_INTERRUPTED",
          error: "A operação foi interrompida. Tente novamente.",
        },
      };
    }
    throw err;
  }
}
