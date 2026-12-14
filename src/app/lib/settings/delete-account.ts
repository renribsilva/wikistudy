"use server";

import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/app/lib/database/db";
import { mediawikiAccounts, users } from "@/app/lib/database/schema";
import { SESSION_COOKIE_NAME } from "@/app/lib/session/session-cryto";
import {
  checkRateLimit,
  formatRetryAfter,
} from "@/app/lib/rate-limit/rate-limit";
import { getUser } from "../authorization/dal";
import { mergeAndDeleteMediaWikiAccount } from "../mediawiki/manage-account/wikistudy-merge";

/** Texto que contas sem senha (Google) precisam digitar para confirmar. */
const CONFIRMATION_WORD = "excluir";

// Tipo "plano": com `strict: false` o TypeScript não estreita uniões por
// boolean, e o formulário precisa ler `error` sem erro de compilação.
type Result = { ok: boolean; error?: string };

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

  // Consulta a conta MediaWiki somente após validar a confirmação.
  const [mediaWikiAccount] = await db
    .select({
      mwUsername: mediawikiAccounts.mwUsername,
    })
    .from(mediawikiAccounts)
    .where(eq(mediawikiAccounts.userId, currentUser.id))
    .limit(1);

  // A conta externa precisa ser mesclada e excluída antes da conta WikiStudy.
  if (mediaWikiAccount) {
    type MergeResult = Awaited<
      ReturnType<typeof mergeAndDeleteMediaWikiAccount>
    >;
    let mergeResult: MergeResult;

    try {
      mergeResult = await mergeAndDeleteMediaWikiAccount(
        mediaWikiAccount.mwUsername,
      );
    } catch (error) {
      console.error("[DeleteAccount] Erro inesperado no WikiStudyMerge:", {
        userId: currentUser.id,
        mwUsername: mediaWikiAccount.mwUsername,
        error,
      });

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
          "Não foi possível mesclar e excluir sua conta MediaWiki. Sua conta WikiStudy foi mantida.",
      };
    }
  }

  // A exclusão local só acontece após a confirmação da operação externa.
  const deleted = await db
    .delete(users)
    .where(eq(users.id, currentUser.id))
    .returning({ id: users.id });

  if (deleted.length === 0) {
    return { ok: false, error: "Usuário não encontrado." };
  }

  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);

  revalidatePath("/", "layout");
  redirect("/login");
}
