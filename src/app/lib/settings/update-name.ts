"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/app/lib/databases/mediawiki-database/db";
import { users } from "@/app/lib/databases/mediawiki-database/schema";
import { getUser } from "../authorization/dal";
import {
  checkRateLimit,
  formatRetryAfter,
} from "@/app/lib/rate-limit/rate-limit";

export async function updateUserName(name: string) {
  const currentUser = await getUser();
  if (!currentUser?.id) {
    return { ok: false as const, error: "Não autenticado." };
  }

  const limit = await checkRateLimit({
    action: "update-name",
    scope: "user",
    identifier: currentUser.id,
    max: 5,
    windowSeconds: 15 * 60,
  });

  if (!limit.allowed) {
    return {
      ok: false as const,
      error: `Muitas tentativas. Tente novamente em ${formatRetryAfter(limit.retryAfterSeconds)}.`,
    };
  }

  const trimmedName = typeof name === "string" ? name.trim() : "";

  if (trimmedName.length < 2 || trimmedName.length > 100) {
    return {
      ok: false as const,
      error: "O nome deve ter entre 2 e 100 caracteres.",
    };
  }

  const updated = await db
    .update(users)
    .set({ name: trimmedName })
    .where(eq(users.id, currentUser.id))
    .returning({ id: users.id, name: users.name });

  if (updated.length === 0) {
    return { ok: false as const, error: "Usuário não encontrado." };
  }

  revalidatePath("/", "layout");
  revalidatePath("/settings/account", "layout");

  return { ok: true as const, name: updated[0].name };
}
