// Orquestra a criação, recuperação e vinculação da conta WikiStudy e MediaWiki.
import "server-only";

import { eq } from "drizzle-orm";
import { db } from "@/app/lib/database/db";
import {
  mediawikiAccountPending,
  mediawikiAccounts,
} from "@/app/lib/database/schema";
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
import { LeaseGuard } from "../classes-types";
import { DistributedLockLostError } from "../lock-lease/classes-types";
import {
  hasCompleteLocalCredentialsSnapshot,
  isCreatingStaleWithLease,
  normalizePositiveMwUserId,
  parseMediawikiCreationStatus,
  recoverAlreadyCreatedPendingAccount,
  runWithLease,
  verifyExistingMediaWikiAccount,
  verifyNewlyCreatedMediaWikiAccount,
} from "./helpers/account-flow-helpers";
import {
  grantSysopGroupToColab,
  hasSysopGroupInMediaWiki,
  lookupMediaWikiUser,
} from "../auth-account/mw-bureau";
import { loginBureaucratSession } from "../auth-account/mw-auth";

export type FlowResult = {
  status: number;
  body: Record<string, unknown>;
};

type InFlightEntry = {
  fencingToken: bigint;
  promise: Promise<FlowResult>;
};

const inFlightAccountFlows = new Map<string, InFlightEntry>();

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
      () =>
        db.query.mediawikiAccounts.findFirst({
          where: eq(mediawikiAccounts.userId, userId),
        }),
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
          verifyExistingMediaWikiAccount(
            existingAccount.mwUsername,
            existingAccount.mwPasswordEncrypted,
            lease.signal,
          ),
        { confirmDbAfter: true },
      );

      if (verification.ok === false) {
        return {
          status: verification.status,
          body: {
            ok: false,
            error: verification.error,
            authenticated: false,
          },
        };
      }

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
            error: bureaucratLogin.error,
            authenticated: false,
            ...(bureaucratLogin.details !== undefined
              ? { details: bureaucratLogin.details }
              : {}),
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
            error: initialGroupsCheck.error,
            authenticated: false,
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
              error: sysopGrant.error,
              authenticated: false,
              ...(sysopGrant.details !== undefined
                ? { details: sysopGrant.details }
                : {}),
            },
          };
        }

        const confirmedGroupsCheck = await runWithLease(
          lease,
          () =>
            hasSysopGroupInMediaWiki(existingAccount.mwUsername, lease.signal),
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
              error:
                confirmedGroupsCheck.ok === false
                  ? confirmedGroupsCheck.error
                  : "A permissão sysop não foi confirmada nos grupos da conta após a concessão.",
              authenticated: false,
            },
          };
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
              error:
                "Não foi possível confirmar o identificador da conta existente no MediaWiki.",
              authenticated: false,
              details: {
                username: existingAccount.mwUsername,
                expectedMwUserId: existingMwUserId,
                lookupError: lookup.error,
              },
            },
          };
        }

        if (lookup.status !== "found" || lookup.userId !== existingMwUserId) {
          return {
            status: 409,
            body: {
              ok: false,
              error:
                "O identificador da conta no MediaWiki não corresponde ao registro vinculado na WikiStudy.",
              authenticated: false,
              details: {
                username: existingAccount.mwUsername,
                expectedMwUserId: existingMwUserId,
                actualMwUserId:
                  lookup.status === "found" ? lookup.userId : null,
                lookupStatus: lookup.status,
              },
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
      const persisted = await runWithLease(
        lease,
        () =>
          persistAccountAndSyncRole(
            {
              userId,
              mwUsername: existingAccount.mwUsername,
              mwUserId,
            },
            lease,
          ),
        { confirmDbBefore: true, confirmDbAfter: true },
      );

      if (persisted.ok === false) {
        return {
          status: persisted.status,
          body: {
            ok: false,
            error: persisted.error,
          },
        };
      }

      await runWithLease(
        lease,
        () => clearPendingMediaWikiAccount(userId, lease),
        { confirmDbBefore: true, confirmDbAfter: true },
      );

      console.info(
        "[MediaWiki] Pendência removida após confirmação de conta existente e sessão.",
        { userId },
      );

      console.info("[MediaWiki] Conta verificada com sucesso:", {
        mwUsername: existingAccount.mwUsername,
        role: persisted.role,
      });

      return {
        status: 200,
        body: {
          ok: true,
          alreadyExists: true,
          authenticated: true,
          username: existingAccount.mwUsername,
          mwUsername: existingAccount.mwUsername,
          ...(mwUserId !== null ? { mwUserId } : {}),
          role: persisted.role,
          message: "Autenticação no MediaWiki confirmada.",
        },
      };
    }

    const pendingAccount = await runWithLease(
      lease,
      () =>
        db.query.mediawikiAccountPending.findFirst({
          where: eq(mediawikiAccountPending.userId, userId),
        }),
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
                error:
                  "Já existe uma criação de conta MediaWiki em andamento para este usuário.",
              },
            };
          }
          break;

        case "CREATED":
          if (hasCompleteCreatedCredentials) {
            return recoverAlreadyCreatedPendingAccount(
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
          error: created.error,
          ...(created.details !== undefined
            ? { details: created.details }
            : {}),
        },
      };
    }

    const { username, password, alreadyVerified, recovered } = created.account;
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
          verifyNewlyCreatedMediaWikiAccount(username, password, lease.signal),
        { confirmDbAfter: true },
      );

      if (verification.ok === false) {
        return {
          status: verification.status,
          body: {
            ok: false,
            error: verification.error,
            authenticated: false,
          },
        };
      }
    }

    const persisted = await runWithLease(
      lease,
      () =>
        persistAccountAndSyncRole(
          {
            userId,
            mwUsername: username,
            plainPassword: password,
            mwUserId,
          },
          lease,
        ),
      { confirmDbBefore: true, confirmDbAfter: true },
    );

    if (persisted.ok === false) {
      return {
        status: persisted.status,
        body: {
          ok: false,
          error: persisted.error,
        },
      };
    }

    await runWithLease(
      lease,
      () => clearPendingMediaWikiAccount(userId, lease),
      { confirmDbBefore: true, confirmDbAfter: true },
    );

    console.info(
      "[MediaWiki] Pendência removida após criação e vinculação de nova conta.",
      { userId },
    );

    console.info("[MediaWiki] Processo concluído com sucesso.");

    return {
      status: 201,
      body: {
        ok: true,
        alreadyExists: false,
        recovered: Boolean(recovered),
        authenticated: true,
        username,
        mwUsername: username,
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
          error:
            "A operação perdeu o lock de execução ou foi substituída por outra tentativa.",
        },
      };
    }
    throw err;
  }
}
