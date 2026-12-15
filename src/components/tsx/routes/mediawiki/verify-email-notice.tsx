"use client";

import { useState, useTransition } from "react";
import { resendVerificationEmail } from "@/app/lib/auth/verification-actions";
import PrimaryButton from "@/components/tsx/buttons/primary/primary-button";
import styles from "./mediawiki.module.css";
import ButtonSpinner from "../../snacks/button-spiner";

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
          Para começar a criar e editar conteúdos no WikiStudy, confirme
          primeiro que o e-mail da sua conta é seu. Enviamos um link de
          confirmação quando você se cadastrou. Se não encontrar, verifique o
          spam ou peça um novo abaixo.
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
            "Reenviar e-mail de confirmação"
          )}
        </PrimaryButton>
      </div>
    </article>
  );
}
