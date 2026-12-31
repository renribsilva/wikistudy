"use server";

import { revalidatePath } from "next/cache";
import { sql } from "drizzle-orm";
import { db } from "@/app/lib/databases/wikistudy-database/db";
import { userPreferences } from "@/app/lib/databases/wikistudy-database/schema";
import { getOptionalUser } from "../authorization/dal";
import {
  checkRateLimit,
  formatRetryAfter,
} from "@/app/lib/rate-limit/rate-limit";
import { SAVED_THEMES, SavedTheme } from "../themes/themes-config";

export async function updateUserTheme(nextTheme: SavedTheme | null) {
  if (nextTheme !== null && !SAVED_THEMES.includes(nextTheme)) {
    return { ok: false as const, error: "Tema inválido." };
  }

  const currentUser = await getOptionalUser();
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

  const normalizedTheme: SavedTheme | null = nextTheme;

  const [saved] = await db
    .insert(userPreferences)
    .values({
      userId: currentUser.id,
      theme: normalizedTheme,
    })
    .onConflictDoUpdate({
      target: userPreferences.userId,
      set: {
        theme: normalizedTheme,
        updatedAt: sql`now()`,
      },
    })
    .returning({ theme: userPreferences.theme });

  revalidatePath("/", "layout");
  revalidatePath("/settings/appearance", "layout");
  revalidatePath("/dashboard", "layout");

  return { ok: true as const, theme: saved?.theme ?? null };
}
