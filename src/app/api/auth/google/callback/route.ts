import crypto from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import {
  createEmailBlindIndex,
  encryptEmail,
} from "@/app/lib/auth/email-crypto";
import { db } from "@/app/lib/databases/mediawiki-database/db";
import { users } from "@/app/lib/databases/mediawiki-database/schema";
import { createSession } from "@/app/lib/session/session-cryto";
import { getSafeCallbackUrl } from "@/app/lib/auth/safe-redirect";

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo";
const OAUTH_STATE_COOKIE = "google_oauth_state";
const OAUTH_CALLBACK_COOKIE = "google_oauth_callback";
const OAUTH_VERIFIER_COOKIE = "google_oauth_verifier";

interface GoogleTokenResponse {
  access_token?: string;
}

interface GoogleUserInfo {
  email?: string;
  email_verified?: boolean;
  name?: string;
}

function redirectToLogin(origin: string, errorCode: string): NextResponse {
  const loginUrl = new URL("/login", origin);
  loginUrl.searchParams.set("error", errorCode);
  const res = NextResponse.redirect(loginUrl);
  res.cookies.delete(OAUTH_STATE_COOKIE);
  res.cookies.delete(OAUTH_CALLBACK_COOKIE);
  res.cookies.delete(OAUTH_VERIFIER_COOKIE);
  return res;
}

/**
 * Processa o retorno do Google OAuth 2.0 / OpenID Connect, cria ou localiza
 * o usuário no banco, abre a sessão (`session`) e redireciona para
 * `/dashboard`.
 */
export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const oauthError = req.nextUrl.searchParams.get("error");

  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const redirectUri = process.env.GOOGLE_REDIRECT_URI?.trim();

  if (oauthError) {
    return redirectToLogin(origin, "google_denied");
  }

  const storedState = req.cookies.get(OAUTH_STATE_COOKIE)?.value;
  if (
    !code ||
    !state ||
    !storedState ||
    state.length !== storedState.length ||
    !crypto.timingSafeEqual(Buffer.from(state), Buffer.from(storedState))
  ) {
    return redirectToLogin(origin, "invalid_state");
  }

  const codeVerifier = req.cookies.get(OAUTH_VERIFIER_COOKIE)?.value;
  if (!codeVerifier) {
    return redirectToLogin(origin, "invalid_state");
  }

  if (!clientId || !clientSecret || !redirectUri) {
    return redirectToLogin(origin, "oauth_config");
  }

  try {
    const tokenRes = await fetch(GOOGLE_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        code_verifier: codeVerifier,
        grant_type: "authorization_code",
      }),
      cache: "no-store",
    });

    if (!tokenRes.ok) {
      return redirectToLogin(origin, "token_exchange");
    }

    const tokenData = (await tokenRes.json()) as GoogleTokenResponse;
    if (!tokenData.access_token) {
      return redirectToLogin(origin, "missing_token");
    }

    const userInfoRes = await fetch(GOOGLE_USERINFO_URL, {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
      cache: "no-store",
    });

    if (!userInfoRes.ok) {
      return redirectToLogin(origin, "userinfo_failed");
    }

    const profile = (await userInfoRes.json()) as GoogleUserInfo;
    const normalizedEmail = profile.email?.trim().toLowerCase();

    if (!normalizedEmail || profile.email_verified !== true) {
      return redirectToLogin(origin, "unverified_email");
    }

    const emailBlindIndex = createEmailBlindIndex(normalizedEmail);
    const emailEncrypted = encryptEmail(normalizedEmail);
    const displayName = profile.name?.trim() || normalizedEmail.split("@")[0];

    const existing = await db
      .select({ id: users.id, sessionVersion: users.sessionVersion })
      .from(users)
      .where(eq(users.emailBlindIndex, emailBlindIndex))
      .limit(1);

    let sessionUser = existing[0];

    if (sessionUser) {
      // Conta já existente com e-mail ainda não confirmado: quem acabou de
      // entrar pelo Google provou ser dono do e-mail. Apaga a senha
      // definida por quem criou a conta (que pode ter usado um e-mail
      // alheio), marca o e-mail como confirmado e derruba todas as sessões
      // abertas incrementando `session_version`.
      const [claimed] = await db
        .update(users)
        .set({
          password: null,
          emailVerifiedAt: new Date(),
          sessionVersion: sql`${users.sessionVersion} + 1`,
        })
        .where(and(eq(users.id, sessionUser.id), isNull(users.emailVerifiedAt)))
        .returning({ id: users.id, sessionVersion: users.sessionVersion });

      if (claimed) {
        console.info(
          "[google-oauth-callback] Conta não verificada assumida pelo dono do e-mail:",
          {
            userId: claimed.id,
          },
        );

        sessionUser = claimed;
      } else {
        // Outra autenticação pode ter confirmado a conta simultaneamente.
        // Busca a versão atualizada para não criar uma sessão obsoleta.
        const [currentUser] = await db
          .select({ id: users.id, sessionVersion: users.sessionVersion })
          .from(users)
          .where(eq(users.id, sessionUser.id))
          .limit(1);

        sessionUser = currentUser;
      }
    } else {
      try {
        const inserted = await db
          .insert(users)
          .values({
            name: displayName,
            emailBlindIndex,
            emailEncrypted,
            password: null,
            emailVerifiedAt: new Date(),
          })
          .returning({ id: users.id, sessionVersion: users.sessionVersion });

        sessionUser = inserted[0];
      } catch (err) {
        const isUniqueViolation =
          typeof err === "object" &&
          err !== null &&
          "code" in err &&
          err.code === "23505";

        if (!isUniqueViolation) {
          throw err;
        }

        // Outra autenticação pode ter criado a conta simultaneamente.
        const [createdUser] = await db
          .select({ id: users.id, sessionVersion: users.sessionVersion })
          .from(users)
          .where(eq(users.emailBlindIndex, emailBlindIndex))
          .limit(1);

        if (!createdUser) {
          throw err;
        }

        sessionUser = createdUser;
      }
    }

    if (!sessionUser) {
      return redirectToLogin(origin, "user_create_failed");
    }

    await createSession(String(sessionUser.id), sessionUser.sessionVersion);

    // Revalida o destino guardado antes de usá-lo (o cookie vem do cliente)
    const destination = getSafeCallbackUrl(
      req.cookies.get(OAUTH_CALLBACK_COOKIE)?.value,
    );
    const res = NextResponse.redirect(new URL(destination, origin));
    res.cookies.delete(OAUTH_STATE_COOKIE);
    res.cookies.delete(OAUTH_CALLBACK_COOKIE);
    res.cookies.delete(OAUTH_VERIFIER_COOKIE);
    return res;
  } catch (err) {
    console.error("[google-oauth-callback]", err);
    return redirectToLogin(origin, "oauth_unexpected");
  }
}
