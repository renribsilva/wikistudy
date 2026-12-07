import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/app/lib/database/db";
import { users } from "@/app/lib/database/schema";
import { decrypt } from "@/app/lib/session/session-cryto";
import { decryptEmail } from "@/app/lib/auth/email-crypto";
import { userPreferences } from "@/app/lib/database/schema";
import { OPTIONAL_THEMES, OptionalTheme } from "../themes/themes-config";

/**
 * Valida a sessão atual a partir do cookie `session` e retorna o `userId`
 * autenticado.
 *
 * Envolvida em `cache()` do React para deduplicar a verificação dentro da
 * mesma requisição. Caso a sessão seja ausente ou inválida, redireciona
 * imediatamente para `/`.
 *
 * @returns Objeto com `{ isAuth: true, userId }` para sessões válidas.
 */
export const verifySession = cache(async () => {
  const cookie = (await cookies()).get("session")?.value;
  const session = await decrypt(cookie);

  if (!session?.userId) {
    redirect("/login");
  }

  return { isAuth: true, userId: String(session.userId) };
});

/**
 * Busca o usuário autenticado se houver sessão válida, sem redirecionar
 * quando anônimo.
 *
 * Ideal para páginas híbridas (como `/dashboard` como home) que exibem
 * conteúdo padrão para visitantes e personalizam quando há usuário logado.
 *
 * @returns Dados do usuário autenticado ou `null` quando não há sessão
 * ou não é encontrado.
 */
export const getOptionalUser = cache(async () => {
  const cookie = (await cookies()).get("session")?.value;
  const session = await decrypt(cookie);

  if (!session?.userId) {
    return null;
  }

  try {
    const data = await db
      .select({
        id: users.id,
        name: users.name,
        emailEncrypted: users.emailEncrypted,
        avatarFace: users.avatarFace,
        role: users.role,
      })
      .from(users)
      .where(eq(users.id, session.userId));

    const user = data[0];
    if (!user) return null;

    return {
      id: user.id,
      name: user.name,
      email: decryptEmail(user.emailEncrypted),
      avatarFace: user.avatarFace,
      role: user.role,
    };
  } catch {
    console.error("Failed to fetch user");
    return null;
  }
});

export const getUser = cache(async () => {
  const session = await verifySession();

  try {
    const data = await db
      .select({
        id: users.id,
        name: users.name,
        emailEncrypted: users.emailEncrypted,
        avatarFace: users.avatarFace,
        role: users.role,
      })
      .from(users)
      .where(eq(users.id, session.userId));

    const user = data[0];
    if (!user) return null;

    return {
      id: user.id,
      name: user.name,
      email: decryptEmail(user.emailEncrypted),
      avatarFace: user.avatarFace,
      role: user.role,
    };
  } catch {
    console.error("Failed to fetch user");
    return null;
  }
});

/**
 * Normaliza o tema opcional vindo do banco (`user_preferences.theme`).
 *
 * `light`, `dark` e `system` são tratados pelo `next-themes` no cliente
 * e não ficam salvos como tema opcional no banco. Se não houver tema
 * opcional válido (ou for `null`), retorna `null`.
 */
function normalizeOptionalTheme(
  value: string | null | undefined,
): OptionalTheme | null {
  if (value && (OPTIONAL_THEMES as readonly string[]).includes(value)) {
    return value as OptionalTheme;
  }
  return null;
}

/**
 * Busca o tema opcional do usuário autenticado sem redirecionar quando anônimo.
 *
 * Ideal para rotas híbridas (como `/dashboard`):
 * - Sem sessão: retorna `null`.
 * - Com sessão e sem tema opcional salvo (`theme` nulo ou sem linha): retorna
 *   `{ theme: null, updatedAt: null }`.
 * - Com sessão e tema opcional salvo (ex.: `"tokyonight"`): retorna
 *   `{ theme: "tokyonight", updatedAt }`.
 */
export const getOptionalUserPreferences = cache(async () => {
  const user = await getOptionalUser();
  if (!user?.id) {
    return null;
  }

  try {
    const [pref] = await db
      .select({
        theme: userPreferences.theme,
        updatedAt: userPreferences.updatedAt,
      })
      .from(userPreferences)
      .where(eq(userPreferences.userId, user.id))
      .limit(1);

    return {
      theme: normalizeOptionalTheme(pref?.theme),
      updatedAt: pref?.updatedAt ?? null,
    };
  } catch (error) {
    console.error("Failed to fetch optional user preferences", error);
    return {
      theme: null,
      updatedAt: null,
    };
  }
});

/**
 * Busca o tema opcional do usuário autenticado exigindo sessão válida.
 *
 * Chama `verifySession()` (redireciona se a sessão for ausente ou
 * inválida) e retorna o tema opcional (`"tokyonight"` ou `null`)
 * para o usuário logado.
 */
export const getUserPreferences = cache(async () => {
  const session = await verifySession();

  try {
    const [pref] = await db
      .select({
        theme: userPreferences.theme,
        updatedAt: userPreferences.updatedAt,
      })
      .from(userPreferences)
      .where(eq(userPreferences.userId, session.userId))
      .limit(1);

    return {
      theme: normalizeOptionalTheme(pref?.theme),
      updatedAt: pref?.updatedAt ?? null,
    };
  } catch (error) {
    console.error("Failed to fetch user preferences", error);
    return null;
  }
});
