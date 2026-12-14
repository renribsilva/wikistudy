import "server-only";

import { and, eq } from "drizzle-orm";
import { db } from "@/app/lib/database/db";
import {
  mediawikiAccountPending,
  mediawikiAccounts,
  type UserRole,
  users,
} from "@/app/lib/database/schema";
import { DisconnectResult } from "./classes-types";

/**
 * Desativa o acesso de colaborador no WikiStudy mantendo o registro da conta
 * MediaWiki para permitir reativação futura sem criar outro usuário na
 * plataforma.
 */
export async function disconnectMediaWikiAccount(
  userId: string,
): Promise<DisconnectResult> {
  const [currentUser] = await db
    .select({
      role: users.role,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!currentUser) {
    return {
      ok: false,
      status: 404,
      error: "Usuário não encontrado no WikiStudy.",
    };
  }

  const [existingAccount] = await db
    .select({
      mwUsername: mediawikiAccounts.mwUsername,
    })
    .from(mediawikiAccounts)
    .where(eq(mediawikiAccounts.userId, userId))
    .limit(1);

  const mwUsername = existingAccount?.mwUsername?.trim();

  if (!existingAccount || !mwUsername) {
    return {
      ok: false,
      status: 404,
      error: "Nenhuma conta MediaWiki vinculada encontrada.",
    };
  }

  const nextRole: UserRole =
    currentUser.role === "colab" ? "user" : currentUser.role;

  try {
    await db.transaction(async (tx) => {
      await tx
        .delete(mediawikiAccountPending)
        .where(eq(mediawikiAccountPending.userId, userId));

      if (currentUser.role === "colab") {
        await tx
          .update(users)
          .set({
            role: "user",
          })
          .where(and(eq(users.id, userId), eq(users.role, "colab")));
      }
    });
  } catch (dbErr) {
    console.error("[MediaWiki] Falha ao desativar modo colaborador:", {
      userId,
      mwUsername,
      error: dbErr,
    });

    return {
      ok: false,
      status: 500,
      error: "Houve falha ao atualizar os dados locais. Tente novamente.",
    };
  }

  console.info("[MediaWiki] Modo colaborador desativado (vínculo mantido):", {
    userId,
    mwUsername,
    previousRole: currentUser.role,
    nextRole,
  });

  return {
    ok: true,
    role: nextRole,
  };
}
