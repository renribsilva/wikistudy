// Orquestra a criação, recuperação e vinculação da conta WikiStudy e MediaWiki.
import "server-only";

import { eq } from "drizzle-orm";
import { db } from "@/app/lib/database/db";
import {
  mediawikiAccountPending,
  mediawikiAccounts,
} from "@/app/lib/database/schema";
import {
  verifyExistingMediaWikiAccount,
  verifyNewlyCreatedMediaWikiAccount,
} from "./account-verification";
import {
  clearPendingMediaWikiAccount,
  persistAccountAndSyncRole,
} from "./account-persistence";
import {
  preparePendingMediaWikiAccount,
  setPendingStatus,
} from "../pending-account";
import { executeMediaWikiAccountCreation } from "./account-creation";
import { acquireDistributedCreationLock } from "@/app/lib/mediawiki/lock-lease/lock";
import {
  fetchMediaWikiUserIdBestEffort,
  hasCompleteLocalCredentialsSnapshot,
  isCreatingStaleWithLease,
  normalizePositiveMwUserId,
  parseMediawikiCreationStatus,
  recoverAlreadyCreatedPendingAccount,
  releaseDistributedCreationLock,
  runWithLease,
} from "./helpers";
import { LeaseGuard } from "../classes-types";
import { CREATION_LOCK_TTL_MS } from "../times";
import {
  AcquiredLock,
  DistributedLockLostError,
  LockClock,
  LockNotAcquiredError,
} from "../lock-lease/classes-types";
import { startLockRenewalLoop } from "../lock-lease/lease";

export type FlowResult = {
  status: number;
  body: Record<string, unknown>;
};

type InFlightEntry = {
  fencingToken: bigint;
  promise: Promise<FlowResult>;
};

const inFlightAccountFlows = new Map<string, InFlightEntry>();

export async function withAccountLease<T>(
  userId: string,
  fn: (lease: LeaseGuard) => Promise<T>,
  clock: LockClock,
  ttlMs = CREATION_LOCK_TTL_MS,
): Promise<T> {
  const lock: AcquiredLock = await acquireDistributedCreationLock(
    userId,
    ttlMs,
  );

  if (!lock.acquired) {
    throw new LockNotAcquiredError();
  }

  let stopLoop:
    | ((stopOptions?: { waitForInFlightMs?: number }) => Promise<void>)
    | undefined;
  let primaryError: unknown;
  let hasPrimaryError = false;

  try {
    const { lease, stop, ready } = startLockRenewalLoop(
      userId,
      lock.ownerToken,
      lock.fencingToken,
      {
        ttlMs,
        clock,
        initialExpiresAtMs: lock.expiresAtMs,
      },
    );
    stopLoop = stop;

    await ready;
    return await fn(lease);
  } catch (err) {
    primaryError = err;
    hasPrimaryError = true;
    throw err;
  } finally {
    if (stopLoop) {
      try {
        await stopLoop({ waitForInFlightMs: Infinity });
      } catch (stopErr) {
        if (!hasPrimaryError) {
          primaryError = stopErr;
          hasPrimaryError = true;
        } else {
          console.error(
            "[withAccountLease] Falha ao parar loop de renovação:",
            stopErr,
          );
        }
      }
    }

    try {
      await releaseDistributedCreationLock(
        userId,
        lock.ownerToken,
        lock.fencingToken,
      );
    } catch (releaseErr) {
      if (!hasPrimaryError) {
        throw releaseErr;
      }
      console.error(
        "[withAccountLease] Falha ao liberar lock no final:",
        releaseErr,
      );
    }

    if (hasPrimaryError) {
      throw primaryError;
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

      const existingMwUserId = normalizePositiveMwUserId(
        (existingAccount as { mwUserId?: unknown }).mwUserId,
      );
      const mwUserId =
        existingMwUserId ??
        (await fetchMediaWikiUserIdBestEffort(
          existingAccount.mwUsername,
          lease,
          `existingAccount:${userId}`,
        ));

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

/**
- Executa o fluxo de criação de uma conta MediaWiki para um usuário,
- evitando execuções duplicadas dentro da mesma instância da aplicação.
 *
- Utiliza o mapa `inFlightAccountFlows` para compartilhar a Promise de uma
- operação já em andamento quando ela pertence ao mesmo usuário e utiliza
- o mesmo fencing token.
 *
- Caso não exista uma operação compatível, inicia uma nova execução e
- registra sua Promise no mapa para permitir o compartilhamento com
- chamadas concorrentes.
 *
- A entrada é removida do mapa ao término da execução, desde que ainda
- corresponda à entrada registrada por esta chamada. Isso evita que uma
- operação anterior remova o registro de uma operação mais recente.
 *
- @param userId - Identificador do usuário para o qual a conta MediaWiki será criada.
- @param lease - Lease que autoriza a execução e fornece o fencing token utilizado
-                para identificar a geração atual da operação.
 *
- @returns Uma Promise com o resultado do fluxo de criação da conta.
 *
- @throws Caso o lease tenha sido perdido localmente antes da execução ou
-         durante a espera por uma operação compartilhada.
 *
- @remarks
- O compartilhamento de Promises é restrito à instância atual da aplicação.
- A exclusividade entre diferentes instâncias é responsabilidade do lease
- distribuído, não deste mecanismo em memória.
 */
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
