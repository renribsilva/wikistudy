"use server";

import bcrypt from "bcryptjs";
import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/app/lib/databases/wikistudy-database/db";
import { users } from "@/app/lib/databases/wikistudy-database/schema";
import { SignupFormSchema } from "@/app/lib/auth/definitions";
import { createSession } from "@/app/lib/session/session-cryto";
import { getUser } from "../authorization/dal";
import {
  checkRateLimit,
  formatRetryAfter,
} from "@/app/lib/rate-limit/rate-limit";

/** Erros seguidos da senha atual que bloqueiam novas tentativas. */
const MAX_FAILED_ATTEMPTS = 5;

/** Janela de contagem e de bloqueio (15 minutos). */
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;

// Tipo "plano": com `strict: false` o TypeScript não estreita uniões por
// boolean, e o formulário precisa ler `error` sem erro de compilação.
type Result = { ok: boolean; error?: string };

/**
 * Define (conta sem senha, como as criadas pelo Google) ou altera
 * (conta com senha) a senha do usuário autenticado.
 *
 * - Em conta com senha, exige a senha atual, com limite de
 *   `MAX_FAILED_ATTEMPTS` erros por janela de 15 minutos.
 * - Incrementa `session_version` (derruba as outras sessões) e emite uma
 *   sessão nova para quem fez a troca, para ele não ser deslogado.
 */
export async function updatePassword(input: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<Result> {
  const currentUser = await getUser();

  const limit = await checkRateLimit({
    action: "update-password",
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

  const { currentPassword, newPassword, confirmPassword } = input;

  if (
    typeof currentPassword !== "string" ||
    typeof newPassword !== "string" ||
    typeof confirmPassword !== "string"
  ) {
    return { ok: false, error: "Dados inválidos." };
  }

  const parsed = SignupFormSchema.shape.password.safeParse(newPassword);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        `Nova senha inválida. ${parsed.error.issues[0]?.message ?? ""}`.trim(),
    };
  }

  if (newPassword !== confirmPassword) {
    return { ok: false, error: "As senhas não coincidem." };
  }

  try {
    const [row] = await db
      .select({
        password: users.password,
        attempts: users.passwordAttempts,
        windowStart: users.passwordAttemptsWindowStart,
      })
      .from(users)
      .where(eq(users.id, currentUser.id))
      .limit(1);

    if (!row) return { ok: false, error: "Usuário não encontrado." };

    if (row.password) {
      const now = Date.now();
      const windowActive =
        row.windowStart !== null &&
        now - row.windowStart.getTime() < ATTEMPT_WINDOW_MS;

      if (windowActive && row.attempts >= MAX_FAILED_ATTEMPTS) {
        return {
          ok: false,
          error: "Muitas tentativas. Aguarde 15 minutos e tente de novo.",
        };
      }

      const matches = await bcrypt.compare(currentPassword, row.password);

      if (!matches) {
        const nowIso = new Date(now).toISOString();
        const cutoffIso = new Date(now - ATTEMPT_WINDOW_MS).toISOString();
        const expired = sql`(${users.passwordAttemptsWindowStart} IS NULL OR ${users.passwordAttemptsWindowStart} < ${cutoffIso}::timestamp)`;

        // Contagem atômica: reinicia a janela se ela já expirou.
        await db
          .update(users)
          .set({
            passwordAttempts: sql`CASE WHEN ${expired} THEN 1 ELSE ${users.passwordAttempts} + 1 END`,
            passwordAttemptsWindowStart: sql`CASE WHEN ${expired} THEN ${nowIso}::timestamp ELSE ${users.passwordAttemptsWindowStart} END`,
          })
          .where(eq(users.id, currentUser.id));

        return { ok: false, error: "Senha atual incorreta." };
      }

      if (newPassword === currentPassword) {
        return {
          ok: false,
          error: "A nova senha deve ser diferente da atual.",
        };
      }
    }

    const hashed = await bcrypt.hash(newPassword, 10);

    const [updated] = await db
      .update(users)
      .set({
        password: hashed,
        sessionVersion: sql`${users.sessionVersion} + 1`,
        passwordAttempts: 0,
        passwordAttemptsWindowStart: null,
      })
      .where(eq(users.id, currentUser.id))
      .returning({ sessionVersion: users.sessionVersion });

    // Sem isto, o incremento derrubaria também a sessão de quem trocou.
    await createSession(currentUser.id, updated.sessionVersion);

    revalidatePath("/dashboard/settings/account");
    return { ok: true };
  } catch (err) {
    console.error("[updatePassword]", err);
    return { ok: false, error: "Não foi possível salvar a senha." };
  }
}
