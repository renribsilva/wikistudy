import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/app/lib/database/db";
import { users, userPreferences } from "@/app/lib/database/schema";
import { decrypt, SESSION_COOKIE_NAME } from "@/app/lib/session/session-cryto";
import { decryptEmail } from "@/app/lib/auth/email-crypto";
import { OPTIONAL_THEMES, OptionalTheme } from "../themes/themes-config";

/**
 * Rota que apaga o cookie de uma sessão revogada e redireciona para
 * `/login`.
 *
 * Server Components não podem apagar cookies; sem essa rota, o `proxy`
 * (que só confere a assinatura do JWT) e o DAL (que confere o banco)
 * ficariam redirecionando um para o outro.
 */
export const SESSION_EXPIRED_PATH = "/api/auth/session-expired";

/**
 * Resultado da validação completa da sessão:
 * - `anonymous`: não há cookie ou o JWT é inválido/expirado.
 * - `revoked`: o JWT é válido, mas o usuário não existe mais ou a
 *   `session_version` no banco é diferente da gravada no token.
 * - `valid`: sessão válida; inclui os dados do usuário.
 */
type SessionState =
  | { status: "anonymous" }
  | { status: "revoked" }
  | {
      status: "valid";
      user: Pick<
        typeof users.$inferSelect,
        "id" | "name" | "emailEncrypted" | "avatarFace" | "role"
      >;
    };

const ALLOWED_MEUTEMA_VARS = new Set([
  "--color-bg-primary-meutema",
  "--color-bg-secondary-meutema",
  "--color-txt-primary-meutema",
  "--color-txt-secondary-meutema",
  "--color-border-button-meutema",
  "--color-accent-meutema",
]);

function normalizeCustomThemeColors(
  raw: Record<string, string> | null | undefined,
): Record<string, string> | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }

  const clean: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (
      ALLOWED_MEUTEMA_VARS.has(key) &&
      typeof value === "string" &&
      /^#[0-9a-fA-F]{6}$/.test(value.trim())
    ) {
      clean[key] = value.trim().toLowerCase();
    }
  }

  return Object.keys(clean).length > 0 ? clean : null;
}

/**
 * Valida o JWT do cookie e confere, no banco, se o usuário ainda existe e
 * se a `session_version` do token continua atual.
 *
 * Faz uma única consulta por requisição (`cache()`), reaproveitada por
 * `verifySession`, `getUser` e `getOptionalUser`.
 *
 * @remarks
 * Falhas de banco são propagadas (página de erro) em vez de tratar o
 * usuário como anônimo, para não mascarar indisponibilidade.
 */
export const getSessionState = cache(async (): Promise<SessionState> => {
  const cookie = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await decrypt(cookie);

  if (!session) {
    return { status: "anonymous" };
  }

  const [row] = await db
    .select({
      id: users.id,
      name: users.name,
      emailEncrypted: users.emailEncrypted,
      avatarFace: users.avatarFace,
      role: users.role,
      sessionVersion: users.sessionVersion,
    })
    .from(users)
    .where(eq(users.id, session.userId))
    .limit(1);

  if (!row || row.sessionVersion !== session.sv) {
    return { status: "revoked" };
  }

  return {
    status: "valid",
    user: {
      id: row.id,
      name: row.name,
      emailEncrypted: row.emailEncrypted,
      avatarFace: row.avatarFace,
      role: row.role,
    },
  };
});

/**
 * Converte o registro do banco no objeto de usuário exposto às páginas.
 */
function toUserView(user: Extract<SessionState, { status: "valid" }>["user"]) {
  return {
    id: user.id,
    name: user.name,
    email: decryptEmail(user.emailEncrypted),
    avatarFace: user.avatarFace,
    role: user.role,
  };
}

/**
 * Valida a sessão atual e retorna o `userId` autenticado.
 *
 * - Sem sessão: redireciona para `/login`.
 * - Sessão revogada: redireciona para `SESSION_EXPIRED_PATH`, que apaga o
 *   cookie antes de ir para `/login`.
 *
 * @returns Objeto com `{ isAuth: true, userId }` para sessões válidas.
 */
export const verifySession = cache(async () => {
  const state = await getSessionState();

  if (state.status === "anonymous") {
    redirect("/login");
  }

  if (state.status === "revoked") {
    redirect(SESSION_EXPIRED_PATH);
  }

  return { isAuth: true, userId: state.user.id };
});

/**
 * Busca o usuário autenticado se houver sessão válida, sem redirecionar
 * quando anônimo.
 *
 * Ideal para páginas híbridas (como `/dashboard` como home) que exibem
 * conteúdo padrão para visitantes e personalizam quando há usuário logado.
 *
 * @remarks
 * Uma sessão revogada também redireciona para `SESSION_EXPIRED_PATH`:
 * se apenas retornasse `null`, o cookie continuaria no navegador e o
 * `proxy` impediria o acesso a `/login` até o JWT expirar.
 *
 * @returns Dados do usuário autenticado ou `null` quando não há sessão.
 */
export const getOptionalUser = cache(async () => {
  const state = await getSessionState();

  if (state.status === "anonymous") {
    return null;
  }

  if (state.status === "revoked") {
    redirect(SESSION_EXPIRED_PATH);
  }

  return toUserView(state.user);
});

/**
 * Retorna o usuário autenticado; redireciona como `verifySession` quando
 * não há sessão válida.
 */
export const getUser = cache(async () => {
  await verifySession();
  const state = await getSessionState();

  if (state.status !== "valid") {
    // Inalcançável: verifySession já redirecionou.
    redirect("/login");
  }

  return toUserView(state.user);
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
 * Busca as preferências visuais do usuário autenticado sem redirecionar
 * quando anônimo.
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
        customThemeName: userPreferences.customThemeName,
        customThemeDescription: userPreferences.customThemeDescription,
        customThemeColors: userPreferences.customThemeColors,
        isCustomThemeActive: userPreferences.isCustomThemeActive,
        updatedAt: userPreferences.updatedAt,
      })
      .from(userPreferences)
      .where(eq(userPreferences.userId, user.id))
      .limit(1);

    return {
      theme: normalizeOptionalTheme(pref?.theme),
      customThemeName: pref?.customThemeName ?? null,
      customThemeDescription: pref?.customThemeDescription ?? null,
      customThemeColors: normalizeCustomThemeColors(pref?.customThemeColors),
      isCustomThemeActive: Boolean(pref?.isCustomThemeActive),
      updatedAt: pref?.updatedAt ?? null,
    };
  } catch (error) {
    console.error("Failed to fetch optional user preferences", error);
    return {
      theme: null,
      customThemeName: null,
      customThemeDescription: null,
      customThemeColors: null,
      isCustomThemeActive: false,
      updatedAt: null,
    };
  }
});

/**
 * Busca as preferências visuais do usuário autenticado exigindo sessão válida.
 */
export const getUserPreferences = cache(async () => {
  const session = await verifySession();

  try {
    const [pref] = await db
      .select({
        theme: userPreferences.theme,
        customThemeName: userPreferences.customThemeName,
        customThemeDescription: userPreferences.customThemeDescription,
        customThemeColors: userPreferences.customThemeColors,
        isCustomThemeActive: userPreferences.isCustomThemeActive,
        updatedAt: userPreferences.updatedAt,
      })
      .from(userPreferences)
      .where(eq(userPreferences.userId, session.userId))
      .limit(1);

    return {
      theme: normalizeOptionalTheme(pref?.theme),
      customThemeName: pref?.customThemeName ?? null,
      customThemeDescription: pref?.customThemeDescription ?? null,
      customThemeColors: normalizeCustomThemeColors(pref?.customThemeColors),
      isCustomThemeActive: Boolean(pref?.isCustomThemeActive),
      updatedAt: pref?.updatedAt ?? null,
    };
  } catch (error) {
    console.error("Failed to fetch user preferences", error);
    return null;
  }
});
