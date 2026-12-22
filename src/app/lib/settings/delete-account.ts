"use server";

import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/app/lib/databases/wikistudy-database/db";
import {
  mediawikiAccounts,
  users,
} from "@/app/lib/databases/wikistudy-database/schema";
import { SESSION_COOKIE_NAME } from "@/app/lib/session/session-cryto";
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

/** Texto que contas sem senha (Google) precisam digitar para confirmar. */
const CONFIRMATION_WORD = "excluir";

type Result = { ok: boolean; error?: string };

type LeaseResult = { ok: true } | { ok: false; error: string };

/**
 * Exclui a conta do usuário autenticado.
 *
 * Exige confirmação:
 * - conta com senha: a senha atual;
 * - conta sem senha (Google): a palavra "excluir".
 *
 * Se houver uma conta MediaWiki vinculada, ela será mesclada na conta
 * institucional e excluída antes da exclusão local.
 *
 * Limite de 5 tentativas por 15 minutos por usuário.
 */
export async function deleteAccount(input: {
  confirmation: string;
}): Promise<Result> {
  const currentUser = await getUser();

  if (!currentUser?.id) {
    return { ok: false, error: "Não autenticado." };
  }

  const confirmation =
    typeof input?.confirmation === "string" ? input.confirmation : "";

  const limit = await checkRateLimit({
    action: "delete-account",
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
    .select({ password: users.password })
    .from(users)
    .where(eq(users.id, currentUser.id))
    .limit(1);

  if (!row) {
    return { ok: false, error: "Usuário não encontrado." };
  }

  if (row.password) {
    const matches =
      confirmation.length > 0 &&
      (await bcrypt.compare(confirmation, row.password));

    if (!matches) {
      return { ok: false, error: "Senha incorreta." };
    }
  } else if (confirmation.trim().toLowerCase() !== CONFIRMATION_WORD) {
    return {
      ok: false,
      error: `Digite "${CONFIRMATION_WORD}" para confirmar.`,
    };
  }

  let leaseResult: LeaseResult;

  // Fica true quando a conta já foi mesclada e excluída na MediaWiki. Serve
  // para orientar o usuário se o lease se perder antes da exclusão local.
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

        // A operação externa precisa terminar antes da exclusão local.
        if (mediaWikiAccount) {
          let mergeResult: Awaited<
            ReturnType<typeof mergeAndDeleteMediaWikiAccount>
          >;

          try {
            mergeResult = await mergeAndDeleteMediaWikiAccount(
              mediaWikiAccount.mwUsername,
            );
          } catch (error) {
            console.error(
              "[DeleteAccount] Erro inesperado no WikiStudyMerge:",
              {
                userId: currentUser.id,
                mwUsername: mediaWikiAccount.mwUsername,
                error,
              },
            );

            return {
              ok: false,
              error:
                "Não foi possível concluir a operação na MediaWiki. Sua conta WikiStudy foi mantida.",
            };
          }

          if (mergeResult.ok === false) {
            console.error("[DeleteAccount] Falha no WikiStudyMerge:", {
              userId: currentUser.id,
              mwUsername: mediaWikiAccount.mwUsername,
              code: mergeResult.code,
              error: mergeResult.error,
            });

            return {
              ok: false,
              error:
                mergeResult.code === "INVALID_SOURCE_ACCOUNT"
                  ? mergeResult.error
                  : "Não foi possível mesclar e excluir sua conta MediaWiki. Sua conta WikiStudy foi mantida.",
            };
          }
        }

        wikiAccountMerged = Boolean(mediaWikiAccount);

        lease.throwIfLostLocally();

        // Confirma a lease no PostgreSQL e exclui o usuário na mesma transação.
        const deleted = await db.transaction(async (tx) => {
          await assertLeaseTokenActiveInTx(tx, currentUser.id, lease);

          return tx
            .delete(users)
            .where(eq(users.id, currentUser.id))
            .returning({ id: users.id });
        });

        if (deleted.length === 0) {
          return {
            ok: false,
            error: "Usuário não encontrado.",
          };
        }

        return { ok: true };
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
      console.error("[DeleteAccount] Lease perdido durante a exclusão:", {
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

    console.error("[DeleteAccount] Falha durante a exclusão:", {
      userId: currentUser.id,
      error,
    });

    return {
      ok: false,
      error:
        "Não foi possível concluir a exclusão da sua conta. Verifique novamente em instantes.",
    };
  }

  if (leaseResult.ok === false) {
    return leaseResult;
  }

  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);

  revalidatePath("/", "layout");
  redirect("/login");
}
