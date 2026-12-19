import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  DEFAULT_LOGIN_REDIRECT,
  getSafeCallbackUrl,
} from "@/app/lib/auth/safe-redirect";

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const OAUTH_STATE_COOKIE = "google_oauth_state";
const OAUTH_CALLBACK_COOKIE = "google_oauth_callback";
const OAUTH_VERIFIER_COOKIE = "google_oauth_verifier";
const STATE_MAX_AGE_SECONDS = 60 * 10; // 10 minutos

/**
 * Inicia o fluxo OAuth 2.0 / OpenID Connect com o Google.
 *
 * Gera um `state` aleatório armazenado em cookie `httpOnly` para validar o
 * retorno no callback e redireciona o navegador para a tela de consentimento.
 *
 * @param req - Requisição HTTP recebida (`NextRequest`).
 * @returns Resposta de redirecionamento para o Google ou para
 * `/login` em caso de falha de configuração.
 */
export async function GET(req: NextRequest) {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const redirectUri = process.env.GOOGLE_REDIRECT_URI?.trim();
  const loginUrl = new URL("/login", req.nextUrl.origin);

  if (!clientId || !redirectUri) {
    loginUrl.searchParams.set("error", "oauth_config");
    return NextResponse.redirect(loginUrl);
  }

  const state = crypto.randomBytes(32).toString("base64url");

  // PKCE (RFC 7636): o `code_verifier` fica só neste navegador (cookie
  // httpOnly); o Google recebe apenas o hash (`code_challenge`).
  const codeVerifier = crypto.randomBytes(32).toString("base64url");
  const codeChallenge = crypto
    .createHash("sha256")
    .update(codeVerifier)
    .digest("base64url");

  const authUrl = new URL(GOOGLE_AUTH_URL);
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("code_challenge", codeChallenge);
  authUrl.searchParams.set("code_challenge_method", "S256");
  authUrl.searchParams.set("prompt", "select_account");

  const res = NextResponse.redirect(authUrl.toString());

  res.cookies.set(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: STATE_MAX_AGE_SECONDS,
    path: "/",
  });

  res.cookies.set(OAUTH_VERIFIER_COOKIE, codeVerifier, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: STATE_MAX_AGE_SECONDS,
    path: "/",
  });

  // Destino pós-login (mesma validação do login por senha). Guardado em cookie
  // porque o fluxo sai do site e volta pelo callback.
  const callbackUrl = getSafeCallbackUrl(
    req.nextUrl.searchParams.get("callbackUrl"),
  );

  if (callbackUrl !== DEFAULT_LOGIN_REDIRECT) {
    res.cookies.set(OAUTH_CALLBACK_COOKIE, callbackUrl, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: STATE_MAX_AGE_SECONDS,
      path: "/",
    });
  } else {
    res.cookies.delete(OAUTH_CALLBACK_COOKIE);
  }

  return res;
}
