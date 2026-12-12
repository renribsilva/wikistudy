"use server";

import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/app/lib/database/db";
import { users } from "@/app/lib/database/schema";
import { SESSION_COOKIE_NAME } from "@/app/lib/session/session-cryto";
import {
  checkRateLimit,
  formatRetryAfter,
} from "@/app/lib/rate-limit/rate-limit";
import { getUser } from "../authorization/dal";

/** Texto que contas sem senha (Google) precisam digitar para confirmar. */
const CONFIRMATION_WORD = "excluir";

// Tipo "plano": com `strict: false` o TypeScript não estreita uniões por
// boolean, e o formulário precisa ler `error` sem erro de compilação.
type Result = { ok: boolean; error?: string };

/**
 * Exclui a conta do usuário autenticado.
 *
 * Exige confirmação, para que uma sessão roubada ou esquecida não apague
 * tudo com um clique:
 * - conta com senha: a senha atual;
 * - conta sem senha (Google): a palavra "excluir".
 *
 * Quem decide o tipo de confirmação é o banco, não o cliente. Limite de
 * 5 tentativas por 15 minutos por usuário.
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
