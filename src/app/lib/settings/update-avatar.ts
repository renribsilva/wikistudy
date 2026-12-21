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

export async function updateAvatarFace(faceId: number) {
  if (
    typeof faceId !== "number" ||
    !Number.isInteger(faceId) ||
    faceId < 1 ||
    faceId > 6
  ) {
    return { ok: false as const, error: "Face inválida." };
  }

  const currentUser = await getUser();
  if (!currentUser?.id) {
    return { ok: false as const, error: "Não autenticado." };
  }

  const limit = await checkRateLimit({
    action: "update-avatar",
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

  const updated = await db
    .update(users)
    .set({ avatarFace: faceId })
    .where(eq(users.id, currentUser.id))
    .returning({ id: users.id, avatarFace: users.avatarFace });

  if (updated.length === 0) {
    return { ok: false as const, error: "Usuário não encontrado." };
  }

  revalidatePath("/", "layout");
  revalidatePath("/settings/account", "layout");

  return { ok: true as const, avatarFace: updated[0].avatarFace };
}
