"use server";

import bcrypt from "bcryptjs";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/app/lib/databases/mediawiki-database/db";
import {
  mediawikiAccounts,
  users,
} from "@/app/lib/databases/mediawiki-database/schema";
import {
  checkRateLimit,
  formatRetryAfter,
} from "@/app/lib/rate-limit/rate-limit";
import { getUser } from "../authorization/dal";
import { mergeAndDeleteMediaWikiAccount } from "../mediawiki/manage-account/wikistudy-merge";
import { withAccountLease } from "@/app/lib/mediawiki/lock-lease/with-account";
import {
  DistributedLockLostError,
  LockNotAcquiredError,
} from "@/app/lib/mediawiki/lock-lease/classes-types";
import {
  assertLeaseTokenActiveInTx,
  postgresClock,
} from "@/app/lib/mediawiki/create-account/account-fetch";
import { updateSession } from "@/app/lib/session/session-cryto";

const CONFIRMATION_WORD = "excluir";

type Result = {
  ok: boolean;
  error?: string;
  code?: string;
};

type LeaseResult =
  | {
      ok: true;
      nextRole: "user" | "admin";
    }
  | {
      ok: false;
      error: string;
      code?: string;
    };

/**
 * Exclui a conta MediaWiki vinculada ao usuário autenticado.
 *
 * Fluxo:
 * 1. Confirma a identidade do usuário.
 * 2. Adquire a lease de gerenciamento da conta.
 * 3. Executa a mesclagem e exclusão na MediaWiki.
 * 4. Após sucesso externo, remove a associação local.
 * 5. Altera o papel de colab para user.
 * 6. Atualiza a sessão autenticada.
 *
 * A conta WikiStudy e os demais dados do usuário são preservados.
 */
export async function deleteMediaWikiAccount(input: {
  confirmation: string;
}): Promise<Result> {
  const currentUser = await getUser();

  if (!currentUser?.id) {
    return {
      ok: false,
      error: "Não autenticado.",
    };
  }

  const confirmation =
    typeof input?.confirmation === "string" ? input.confirmation : "";

  const limit = await checkRateLimit({
    action: "delete-mediawiki-account",
    scope: "user",
    identifier: currentUser.id,
    max: 5,
    windowSeconds: 15 * 60,
  });

  if (!limit.allowed) {
    return {
      ok: false,
      error: `Muitas tentativas. Tente novamente em ${formatRetryAfter(limit.retryAfterSeconds)}.`,
    };
  }

  const [row] = await db
    .select({
      password: users.password,
    })
    .from(users)
    .where(eq(users.id, currentUser.id))
    .limit(1);

  if (!row) {
    return {
      ok: false,
      error: "Usuário não encontrado.",
    };
  }

  if (row.password) {
    const matches =
      confirmation.length > 0 &&
      (await bcrypt.compare(confirmation, row.password));

    if (!matches) {
      return {
        ok: false,
        error: "Senha incorreta.",
      };
    }
  } else if (confirmation.trim().toLowerCase() !== CONFIRMATION_WORD) {
    return {
      ok: false,
      error: `Digite "${CONFIRMATION_WORD}" para confirmar.`,
    };
  }

  let leaseResult: LeaseResult;

  // Fica true quando a conta já foi mesclada e excluída na MediaWiki. Serve
  // para orientar o usuário se o lease se perder antes da limpeza local.
  let wikiAccountMerged = false;

  try {
    leaseResult = await withAccountLease(
      currentUser.id,
      async (lease): Promise<LeaseResult> => {
        lease.throwIfLostLocally();

        // Consulta a associação MediaWiki dentro da lease.
        const [mediaWikiAccount] = await db
          .select({
            mwUsername: mediawikiAccounts.mwUsername,
          })
          .from(mediawikiAccounts)
          .where(eq(mediawikiAccounts.userId, currentUser.id))
          .limit(1);

        if (!mediaWikiAccount) {
          return {
            ok: false,
            error: "Nenhuma conta MediaWiki está vinculada ao seu usuário.",
          };
        }

        // Executa a operação externa antes de qualquer alteração local.
        let mergeResult: Awaited<
          ReturnType<typeof mergeAndDeleteMediaWikiAccount>
        >;

        try {
          mergeResult = await mergeAndDeleteMediaWikiAccount(
            mediaWikiAccount.mwUsername,
          );
        } catch (error) {
          console.error(
            "[DeleteMediaWikiAccount] Erro inesperado no WikiStudyMerge:",
            {
              userId: currentUser.id,
              mwUsername: mediaWikiAccount.mwUsername,
              error,
            },
          );

          return {
            ok: false,
            error:
              "Não foi possível concluir a operação na MediaWiki. Sua associação foi mantida.",
          };
        }

        if (mergeResult.ok === false) {
          console.error("[DeleteMediaWikiAccount] Falha no WikiStudyMerge:", {
            userId: currentUser.id,
            mwUsername: mediaWikiAccount.mwUsername,
            code: mergeResult.code,
            error: mergeResult.error,
          });

          return {
            ok: false,
            code: mergeResult.code,
            error:
              mergeResult.code === "INVALID_SOURCE_ACCOUNT"
                ? mergeResult.error
                : "Não foi possível mesclar e excluir sua conta MediaWiki. Sua associação foi mantida.",
          };
        }

        wikiAccountMerged = true;

        lease.throwIfLostLocally();

        // Atualiza o banco local somente após sucesso na MediaWiki.
        const nextRole = await db.transaction(async (tx) => {
          await assertLeaseTokenActiveInTx(tx, currentUser.id, lease);

          const [user] = await tx
            .select({
              role: users.role,
            })
            .from(users)
            .where(eq(users.id, currentUser.id))
            .limit(1);

          if (!user) {
            throw new Error("Usuário não encontrado.");
          }

          const [deletedAccount] = await tx
            .delete(mediawikiAccounts)
            .where(
              and(
                eq(mediawikiAccounts.userId, currentUser.id),
                eq(mediawikiAccounts.mwUsername, mediaWikiAccount.mwUsername),
              ),
            )
            .returning({
              userId: mediawikiAccounts.userId,
            });

          if (!deletedAccount) {
            return null;
          }

          const role = user.role === "colab" ? "user" : user.role;

          if (user.role === "colab") {
            await tx
              .update(users)
              .set({ role: "user" })
              .where(eq(users.id, currentUser.id));
          }

          return role;
        });

        if (nextRole === null) {
          return {
            ok: false,
            error:
              "A associação MediaWiki não foi encontrada durante a atualização local.",
          };
        }

        return {
          ok: true,
          nextRole,
        };
      },
      postgresClock,
    );
  } catch (error) {
    if (error instanceof LockNotAcquiredError) {
      return {
        ok: false,
        error:
          "Já existe uma operação de gerenciamento da sua conta em andamento. Tente novamente em instantes.",
      };
    }

    if (error instanceof DistributedLockLostError) {
      console.error("[DeleteMediaWikiAccount] Lease perdido:", {
        userId: currentUser.id,
        wikiAccountMerged,
      });

      return {
        ok: false,
        error: wikiAccountMerged
          ? "Sua conta MediaWiki já foi excluída, mas a operação foi interrompida antes de concluir. Tente novamente para finalizar."
          : "A operação foi interrompida. Tente novamente.",
      };
    }

    console.error("[DeleteMediaWikiAccount] Falha durante a desvinculação:", {
      userId: currentUser.id,
      error,
    });

    return {
      ok: false,
      error:
        "Não foi possível concluir a desvinculação da conta MediaWiki. Tente novamente em instantes.",
    };
  }

  if (leaseResult.ok === false) {
    return leaseResult;
  }

  // Atualiza o papel armazenado no cookie da sessão.
  await updateSession(leaseResult.nextRole);

  revalidatePath("/", "layout");

  return {
    ok: true,
  };
}
