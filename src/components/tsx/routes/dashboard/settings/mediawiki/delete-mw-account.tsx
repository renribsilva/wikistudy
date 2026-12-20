"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./mediawiki.module.css";
import { PasswordInput } from "@/components/tsx/inputs/password-input";
import PrimaryInput from "@/components/tsx/inputs/primary/primary-input";
import ButtonSpinner from "@/components/tsx/snacks/button-spiner";

interface DeleteMediaWikiAccountCardProps {
  hasPassword: boolean;
  onDelete: (input: {
    confirmation: string;
  }) => Promise<{ ok: boolean; error?: string; code?: string }>;
}

export function DeleteMediaWikiAccountCard({
  hasPassword,
  onDelete,
}: DeleteMediaWikiAccountCardProps) {
  const router = useRouter();

  const [confirming, setConfirming] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  async function handleConfirmDelete() {
    setErrorMessage(null);
    setNoticeMessage(null);
    setDeleting(true);

    try {
      const result = await onDelete({ confirmation });

      if (!result.ok) {
        if (result.code === "INVALID_SOURCE_ACCOUNT") {
          setNoticeMessage(
            result.error ?? "A conta institucional não pode ser excluída.",
          );
        } else {
          setErrorMessage(
            result.error ?? "Não foi possível excluir a conta MediaWiki.",
          );
        }

        setDeleting(false);
        return;
      }

      router.refresh();
    } catch {
      setErrorMessage("Erro ao excluir a conta MediaWiki. Tente novamente.");
      setDeleting(false);
    }
  }

  return (
    <article className={styles.delete_article}>
      <div className={styles.delete_article_header}>
        <div className={styles.delete_article_title}>
          <h2 className={styles.delete_article_title_h2}>
            Excluir conta MediaWiki
          </h2>
        </div>

        <p className={styles.delete_article_p}>
          A exclusão remove permanentemente sua conta MediaWiki e encerra seu
          acesso a ela. Suas contribuições serão mescladas à conta institucional
          do WikiStudy. Sua conta WikiStudy, seu perfil e seu acesso à
          plataforma permanecerão ativos. Essa operação não exclui sua conta
          WikiStudy e não poderá ser desfeita.
        </p>
      </div>

      {!confirming ? (
        <div className={styles.delete_article_footer}>
          {errorMessage && (
            <p role="alert" className={styles.delete_error}>
              {errorMessage}
            </p>
          )}

          {noticeMessage && (
            <p role="status" className={styles.delete_article_p}>
              {noticeMessage}
            </p>
          )}

          <button
            type="button"
            disabled={deleting}
            onClick={() => {
              setErrorMessage(null);
              setNoticeMessage(null);
              setConfirming(true);
            }}
            className={styles.delete_danger_button}
          >
            Excluir conta MediaWiki
          </button>
        </div>
      ) : (
        <>
          <div className={styles.delete_article_body}>
            <label htmlFor="delete-mediawiki-confirmation">
              {hasPassword
                ? "Digite sua senha para confirmar"
                : 'Digite "excluir" para confirmar'}
            </label>

            {hasPassword ? (
              <PasswordInput
                id="delete-mediawiki-confirmation"
                noAutofill
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                disabled={deleting}
              />
            ) : (
              <PrimaryInput
                id="delete-mediawiki-confirmation"
                type="text"
                autoComplete="off"
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                disabled={deleting}
              />
            )}
          </div>

          <div className={styles.delete_article_footer_between}>
            {errorMessage && (
              <p role="alert" className={styles.delete_error}>
                {errorMessage}
              </p>
            )}

            {noticeMessage && (
              <p role="status" className={styles.delete_article_p}>
                {noticeMessage}
              </p>
            )}

            <div className={styles.delete_article_footer_between_buttons}>
              <button
                type="button"
                disabled={deleting || confirmation.length === 0}
                onClick={handleConfirmDelete}
                className={styles.delete_danger_button}
              >
                {deleting ? (
                  <div className={styles.delete_danger_button_process}>
                    <ButtonSpinner />
                    Excluindo...
                  </div>
                ) : (
                  "Confirmar exclusão"
                )}
              </button>

              <button
                type="button"
                disabled={deleting}
                onClick={() => {
                  setConfirming(false);
                  setConfirmation("");
                  setErrorMessage(null);
                  setNoticeMessage(null);
                }}
                className={styles.delete_secondary_button}
              >
                Cancelar
              </button>
            </div>
          </div>
        </>
      )}
    </article>
  );
}
