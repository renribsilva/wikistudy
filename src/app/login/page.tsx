"use client";

import { Suspense, useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { login } from "@/app/lib/auth/actions";
import styles from "./login.module.css";
import GoogleSignInButton from "@/components/tsx/buttons/google-button";
import { PasswordInput } from "@/components/tsx/inputs/password-input";
import ButtonSpinner from "@/components/tsx/snacks/button-spiner";
import LegalNotice from "@/components/tsx/routes/login-signup/legal-notice";
import PrimaryInput from "@/components/tsx/inputs/primary/primary-input";
import PrimaryInnerLink from "@/components/tsx/links/primary/primary-inner-link";
import PrimaryButton from "@/components/tsx/buttons/primary/primary-button";
import { Card } from "@/components/tsx/snacks/card";

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  google_denied: "O login com Google foi cancelado.",
  invalid_state:
    "Sessão de autenticação expirada ou inválida. Tente novamente.",
  oauth_config: "Configuração do login com Google incompleta no servidor.",
  token_exchange: "Falha ao concluir a autenticação com o Google.",
  unverified_email: "A conta Google precisa ter o e-mail verificado.",
};

function LoginContent() {
  const [state, action, pending] = useActionState(login, undefined);
  const searchParams = useSearchParams();
  const oauthError = searchParams.get("error");
  const callbackUrl = searchParams.get("callbackUrl");
  const googleHref = callbackUrl
    ? `/api/auth/google?callbackUrl=${encodeURIComponent(callbackUrl)}`
    : "/api/auth/google";
  const oauthErrorMessage = oauthError
    ? (OAUTH_ERROR_MESSAGES[oauthError] ??
      "Não foi possível entrar com o Google.")
    : null;

  return (
    <div className={styles.login_wrapper}>
      <Card className={styles.login_card}>
        <h1 className={styles.login_title}>Entrar</h1>

        {oauthErrorMessage && (
          <p role="alert" className={styles.form_alert}>
            {oauthErrorMessage}
          </p>
        )}

        <GoogleSignInButton href={googleHref} />

        <div className={styles.oauth_divider}>
          <span>ou</span>
        </div>

        <form action={action} className={styles.login_form}>
          <input type="hidden" name="callbackUrl" value={callbackUrl ?? ""} />
          <div className={styles.field_group}>
            <label htmlFor="email" className={styles.field_label}>
              E-mail
            </label>
            <PrimaryInput
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              required
              disabled={pending}
            />
            {state?.errors?.email && (
              <p className={styles.field_error}>{state.errors.email[0]}</p>
            )}
          </div>

          <div className={styles.field_group}>
            <div className={styles.field_group_header}>
              <label htmlFor="password" className={styles.field_label}>
                Senha
              </label>
              <PrimaryInnerLink
                href="/login/forgot-password"
                className={styles.forgot_link}
              >
                Esqueceu a senha?
              </PrimaryInnerLink>
            </div>

            <PasswordInput
              id="password"
              name="password"
              autoComplete="current-password"
              disabled={pending}
            />
            {state?.errors?.password && (
              <p className={styles.field_error}>{state.errors.password[0]}</p>
            )}
          </div>

          {state?.message && (
            <p className={styles.form_alert}>{state.message}</p>
          )}
          <PrimaryButton
            type="submit"
            disabled={pending}
            aria-busy={pending}
            className={styles.submit_button}
          >
            {pending && <ButtonSpinner />}
            <span>{pending ? "Entrando..." : "Entrar"}</span>
          </PrimaryButton>
        </form>
        <LegalNotice />
        <p className={styles.signup_prompt}>
          Ainda não tem conta?{" "}
          <PrimaryInnerLink href="/signup">Criar conta</PrimaryInnerLink>
        </p>
      </Card>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginContent />
    </Suspense>
  );
}
