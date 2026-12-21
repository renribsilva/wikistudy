"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/app/lib/databases/mediawiki-database/db";
import { userPreferences } from "@/app/lib/databases/mediawiki-database/schema";
import { getUser } from "../authorization/dal";
import {
  checkRateLimit,
  formatRetryAfter,
} from "@/app/lib/rate-limit/rate-limit";
import { OPTIONAL_THEMES, OptionalTheme } from "../themes/themes-config";

export async function updateUserTheme(nextTheme: OptionalTheme | null) {
  if (nextTheme !== null && !OPTIONAL_THEMES.includes(nextTheme)) {
    return { ok: false as const, error: "Tema inválido." };
  }

  const currentUser = await getUser();
  if (!currentUser?.id) {
    return { ok: false as const, error: "Não autenticado." };
  }

  const limit = await checkRateLimit({
    action: "update-theme",
    scope: "user",
    identifier: currentUser.id,
    max: 30,
    windowSeconds: 15 * 60,
  });

  if (!limit.allowed) {
    return {
      ok: false as const,
      error: `Muitas tentativas. Tente novamente em ${formatRetryAfter(limit.retryAfterSeconds)}.`,
    };
  }

  const normalizedTheme: OptionalTheme | null = nextTheme;

  const [saved] = await db
    .insert(userPreferences)
    .values({
      userId: currentUser.id,
      theme: normalizedTheme,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: userPreferences.userId,
      set: {
        theme: normalizedTheme,
        updatedAt: new Date(),
      },
    })
    .returning({ theme: userPreferences.theme });

  revalidatePath("/", "layout");
  revalidatePath("/settings/appearance", "layout");
  revalidatePath("/dashboard", "layout");

  return { ok: true as const, theme: saved?.theme ?? null };
}
