"use client";

import { useState } from "react";
import styles from "./account.module.css";
import { PasswordInput } from "@/components/tsx/inputs/password-input";
import PrimaryInput from "@/components/tsx/inputs/primary/primary-input";
import ButtonSpinner from "@/components/tsx/snacks/button-spiner";

interface DeleteAccountCardProps {
  hasPassword: boolean;
  isEditor: boolean;
  onDelete?: (input: {
    confirmation: string;
  }) => Promise<{ ok: boolean; error?: string } | void> | void;
}

export function DeleteAccountCard({
  hasPassword,
  isEditor,
  onDelete,
}: DeleteAccountCardProps) {
  const [confirming, setConfirming] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleConfirmDelete() {
    setErrorMessage(null);
    if (!onDelete) return;

    setDeleting(true);

    try {
      const result = await onDelete({ confirmation });

      if (result && "ok" in result && !result.ok) {
        setErrorMessage(result.error ?? "Não foi possível excluir sua conta.");
        setDeleting(false);
      }
    } catch {
      setErrorMessage("Erro ao excluir sua conta. Tente novamente.");
      setDeleting(false);
    }
  }

  return (
    <article className={styles.delete_article}>
      <div className={styles.delete_article_header}>
        <div className={styles.delete_article_title}>
          <h2 className={styles.delete_article_title_h2}>
            Excluir conta WikiStudy
          </h2>
        </div>

        {isEditor ? (
          <p className={styles.delete_article_p}>
            Ao excluir sua conta WikiStudy, seu acesso à plataforma e às
            ferramentas de edição será encerrado permanentemente. Sua conta
            MediaWiki vinculada também será excluída. Antes disso, suas
            contribuições serão mescladas à conta institucional do WikiStudy.
            Sua conta e seu acesso à plataforma não poderão ser recuperados após
            a exclusão.
          </p>
        ) : (
          <p className={styles.delete_article_p}>
            Ao excluir sua conta WikiStudy, seu perfil e seu acesso à plataforma
            serão removidos permanentemente. Se você possuir uma conta MediaWiki
            vinculada, ela também será excluída, e suas contribuições serão
            mescladas à conta institucional do WikiStudy. Essa ação é permanente
            e não poderá ser desfeita.
          </p>
        )}
      </div>

      {!confirming ? (
        <div className={styles.delete_article_footer}>
          {errorMessage && (
            <p role="alert" className={styles.delete_error}>
              {errorMessage}
            </p>
          )}

          <button
            type="button"
            disabled={deleting}
            onClick={() => {
              setErrorMessage(null);
              setConfirming(true);
            }}
            className={styles.delete_danger_button}
          >
            Excluir minha conta
          </button>
        </div>
      ) : (
        <>
          <div className={styles.delete_article_body}>
            <label htmlFor="delete-confirmation">
              {hasPassword
                ? "Digite sua senha atual para confirmar"
                : 'Digite "excluir" para confirmar'}
            </label>

            {hasPassword ? (
              <PasswordInput
                id="delete-confirmation"
                noAutofill
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                disabled={deleting}
              />
            ) : (
              <PrimaryInput
                id="delete-confirmation"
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
                  "Confirmar exclusão definitiva"
                )}
              </button>

              <button
                type="button"
                disabled={deleting}
                onClick={() => {
                  setConfirming(false);
                  setConfirmation("");
                  setErrorMessage(null);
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
