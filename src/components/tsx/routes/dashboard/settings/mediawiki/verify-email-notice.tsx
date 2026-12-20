"use client";

import { useState, useTransition } from "react";
import { resendVerificationEmail } from "@/app/lib/auth/verification-actions";
import PrimaryButton from "@/components/tsx/buttons/primary/primary-button";
import styles from "./mediawiki.module.css";
import ButtonSpinner from "@/components/tsx/snacks/button-spiner";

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
    <article className={styles.mediawiki_article}>
      <div className={styles.mediawiki_article_header}>
        <div className={styles.mediawiki_article_title}>
          <h2 className={styles.mediawiki_article_title_h2}>
            Confirme seu e-mail
          </h2>
        </div>

        <p className={styles.mediawiki_article_p}>
          Para criar a sua conta de colaborador, confirme primeiro que o e-mail
          da sua conta é seu. Peça o link de confirmação abaixo e, se não o
          encontrar, verifique o spam.
        </p>
      </div>
      <div className={styles.mediawiki_article_footer_between}>
        {message && (
          <p role="status" className={styles.mediawiki_article_p}>
            {message}
          </p>
        )}

        <PrimaryButton
          type="button"
          onClick={handleResend}
          disabled={isPending}
          aria-busy={isPending}
        >
          {isPending ? (
            <div className={styles.mediawiki_article_footer_button}>
              <ButtonSpinner />
              Enviando...
            </div>
          ) : (
            "Enviar e-mail de confirmação"
          )}
        </PrimaryButton>
      </div>
    </article>
  );
}
