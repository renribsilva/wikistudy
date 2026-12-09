"use client";

import { useActionState, useState } from "react";
import { requestPasswordReset } from "@/app/lib/auth/actions";
import type { FormState } from "@/app/lib/auth/definitions";
import styles from "./forgot.module.css";
import ButtonSpinner from "@/components/tsx/snacks/button-spiner";
import PrimaryInput from "@/components/tsx/buttons/primary/primary-input";
import PrimaryButton from "@/components/tsx/buttons/primary/primary-button";
import PrimaryInnerLink from "@/components/tsx/buttons/primary/primary-inner-link";
import { Card } from "@/components/tsx/snacks/card";

export default function ForgotPasswordPage() {
  const [state, action, pending] = useActionState<FormState, FormData>(
    requestPasswordReset,
    undefined,
  );
  const [email, setEmail] = useState("");
  const [dismissedNotice, setDismissedNotice] = useState(false);

  const emailError = state?.errors?.email?.[0];
  const noticeMessage = !dismissedNotice ? state?.message : undefined;

  return (
    <div className={styles.login_wrapper}>
      <Card className={styles.login_card}>
        <h1 className={styles.login_title}>Esqueceu a senha?</h1>
        <p className={styles.login_subtitle}>
          Digite seu e-mail para receber o link de redefinição.
        </p>

        <form action={action} className={styles.login_form}>
          <div className={styles.field_group}>
            <label htmlFor="email" className={styles.field_label}>
              E-mail
            </label>
            <PrimaryInput
              id="email"
              name="email"
              type="email"
              value={email}
              autoComplete="email"
              required
              disabled={pending}
              aria-invalid={Boolean(emailError)}
              aria-describedby={emailError ? "email-error" : undefined}
              onChange={(event) => {
                setEmail(event.target.value);
                if (state?.message) setDismissedNotice(true);
              }}
              className={styles.field_input}
            />
            {emailError && (
              <p id="email-error" role="alert" className={styles.field_error}>
                {emailError}
              </p>
            )}
          </div>

          {noticeMessage && (
            <p role="status" className={styles.form_notice}>
              {noticeMessage}
            </p>
          )}

          <PrimaryButton
            type="submit"
            disabled={pending}
            aria-busy={pending}
            onClick={() => setDismissedNotice(false)}
          >
            {pending && <ButtonSpinner />}
            <span>{pending ? "Enviando..." : "Enviar link"}</span>
          </PrimaryButton>
        </form>
        <p className={styles.signup_prompt}>
          Lembrou a senha?{" "}
          <PrimaryInnerLink href="/login">Voltar para entrar</PrimaryInnerLink>
        </p>
      </Card>
    </div>
  );
}
