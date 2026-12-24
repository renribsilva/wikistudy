"use server";

import { and, eq, isNotNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/app/lib/databases/wikistudy-database/db";
import { userPreferences } from "@/app/lib/databases/wikistudy-database/schema";
import { getOptionalUser } from "../authorization/dal";

/**
 * Remove o tema opcional salvo quando um tema padrão é escolhido.
 * Não redireciona visitantes: para eles, o tema fica só no navegador.
 */
export async function clearUserTheme() {
  const user = await getOptionalUser();
  if (!user?.id) return;

  const cleared = await db
    .update(userPreferences)
    .set({ theme: null, updatedAt: new Date() })
    .where(
      and(
        eq(userPreferences.userId, user.id),
        isNotNull(userPreferences.theme),
      ),
    )
    .returning({ userId: userPreferences.userId });

  if (cleared.length > 0) {
    revalidatePath("/", "layout");
  }
}
