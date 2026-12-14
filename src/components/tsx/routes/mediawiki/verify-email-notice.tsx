"use client";

import { useState, useTransition } from "react";
import { resendVerificationEmail } from "@/app/lib/auth/verification-actions";
import PrimaryButton from "@/components/tsx/buttons/primary/primary-button";
import styles from "./mediawiki.module.css";

/**
 * Aviso exibido na página da Conta MediaWiki enquanto o e-mail não foi
 * confirmado, com botão para reenviar o link de confirmação.
 */
export function VerifyEmailNotice() {
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleResend() {
    startTransition(async () => {
      const result = await resendVerificationEmail();
      setMessage(result.message);
    });
  }

  return (
    <section
      aria-labelledby="verify-email-heading"
      className={styles.mediawiki_section}
    >
      <span id="verify-email-heading" className={styles.mediawiki_info_label}>
        Confirme seu e-mail
      </span>

      <p className={styles.mediawiki_section_text}>
        Para começar a criar e editar conteúdos no WikiStudy, confirme primeiro
        que o e-mail da sua conta é seu. Enviamos um link de confirmação quando
        você se cadastrou. Se não encontrar, verifique o spam ou peça um novo
        abaixo.
      </p>

      <PrimaryButton
        type="button"
        onClick={handleResend}
        disabled={isPending}
        aria-busy={isPending}
      >
        {isPending ? "Enviando..." : "Reenviar e-mail de confirmação"}
      </PrimaryButton>

      {message && (
        <p role="status" className={styles.mediawiki_section_text}>
          {message}
        </p>
      )}
    </section>
  );
}
