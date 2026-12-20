"use client";

import { useId, useState, type SyntheticEvent } from "react";
import { useRouter } from "next/navigation";
import styles from "./account.module.css";
import PrimaryInput from "@/components/tsx/inputs/primary/primary-input";
import PrimaryButton from "@/components/tsx/buttons/primary/primary-button";
import ButtonSpinner from "@/components/tsx/snacks/button-spiner";

interface NameFormCardProps {
  initialName?: string | null;
  onSave?: (name: string) => Promise<{
    ok: boolean;
    error?: string;
    name?: string | null;
  } | void> | void;
}

export function NameFormCard({ initialName = "", onSave }: NameFormCardProps) {
  const router = useRouter();
  const formId = useId();
  const [name, setName] = useState(initialName ?? "");
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSavedMessage(null);

    if (!onSave) return;

    setSaving(true);
    try {
      const result = await onSave(name);
      if (result && "ok" in result && !result.ok) {
        setErrorMessage(result.error ?? "Não foi possível atualizar o nome.");
        return;
      }

      if (
        result &&
        "ok" in result &&
        result.ok &&
        typeof result.name === "string"
      ) {
        setName(result.name);
      }

      setSavedMessage("Nome atualizado.");
      router.refresh();
    } catch {
      setErrorMessage("Erro ao atualizar o nome. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <article className={styles.name_article}>
      <div className={styles.name_article_header}>
        <div className={styles.name_article_title}>
          <h2 className={styles.name_article_title_h2}>Nome de exibição</h2>
        </div>
        <p className={styles.name_article_p}>
          Escolha como seu nome aparece no perfil e no menu.
        </p>
      </div>
      <div className={styles.name_article_body}>
        <form id={formId} onSubmit={handleSubmit} className={styles.name_form}>
          <PrimaryInput
            id="display-name-input"
            type="text"
            value={name}
            maxLength={32}
            disabled={saving}
            onChange={(e) => {
              setName(e.target.value);
              if (savedMessage) setSavedMessage(null);
            }}
            placeholder="Seu nome"
          />
        </form>
      </div>
      <div className={styles.name_article_footer_between}>
        {savedMessage ? (
          <p role="status" className={styles.name_article_status}>
            {savedMessage}
          </p>
        ) : errorMessage ? (
          <p role="alert" className={styles.name_article_error}>
            {errorMessage}
          </p>
        ) : (
          <p className={styles.name_article_p}>Use no máximo 32 caracteres.</p>
        )}

        <PrimaryButton type="submit" form={formId} disabled={saving}>
          {saving ? <ButtonSpinner /> : ""}
          {saving ? "Salvando..." : "Salvar nome"}
        </PrimaryButton>
      </div>
    </article>
  );
}
