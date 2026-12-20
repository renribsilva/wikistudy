"use client";

import { useId, useState, type SyntheticEvent } from "react";
import { useRouter } from "next/navigation";
import styles from "./account.module.css";
import { PasswordInput } from "@/components/tsx/inputs/password-input";
import PrimaryButton from "@/components/tsx/buttons/primary/primary-button";
import ButtonSpinner from "@/components/tsx/snacks/button-spiner";

interface PasswordFormCardProps {
  hasPassword: boolean;
  onSave: (input: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) => Promise<{ ok: boolean; error?: string }>;
}

export function PasswordFormCard({
  hasPassword,
  onSave,
}: PasswordFormCardProps) {
  const router = useRouter();
  const formId = useId();
  const [formKey, setFormKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  const title = hasPassword ? "Alterar senha" : "Definir senha";

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSavedMessage(null);

    const formData = new FormData(event.currentTarget);
    const currentPassword = String(formData.get("currentPassword") ?? "");
    const newPassword = String(formData.get("newPassword") ?? "");
    const confirmPassword = String(formData.get("confirmPassword") ?? "");

    if (newPassword !== confirmPassword) {
      setErrorMessage("As senhas não coincidem.");
      return;
    }

    setSaving(true);

    try {
      const result = await onSave({
        currentPassword,
        newPassword,
        confirmPassword,
      });

      if (!result.ok) {
        setErrorMessage(result.error ?? "Não foi possível salvar a senha.");
        return;
      }

      setFormKey((prev) => prev + 1);
      setSavedMessage(
        hasPassword
          ? "Senha alterada. Os outros dispositivos foram desconectados."
          : "Senha definida. Agora você também pode entrar com e-mail e senha.",
      );
      router.refresh();
    } catch {
      setErrorMessage("Erro ao salvar a senha. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <article className={styles.password_article}>
      <div className={styles.password_article_header}>
        <div className={styles.password_article_title}>
          <h2 className={styles.password_article_title_h2}>{title}</h2>
        </div>
        <p className={styles.password_article_p}>
          {hasPassword
            ? "Informe a senha atual e escolha uma nova."
            : "Sua conta entra pelo Google. Defina uma senha para também entrar com e-mail e senha."}
        </p>
      </div>

      <div className={styles.password_article_body}>
        <form
          id={formId}
          key={formKey}
          onSubmit={handleSubmit}
          className={styles.password_form}
        >
          {hasPassword && (
            <PasswordInput
              id="current-password"
              name="currentPassword"
              autoComplete="current-password"
              placeholder="Senha atual"
              disabled={saving}
            />
          )}
          <PasswordInput
            id="new-password"
            name="newPassword"
            autoComplete="new-password"
            placeholder="Nova senha"
            disabled={saving}
          />
          <PasswordInput
            id="confirm-password"
            name="confirmPassword"
            autoComplete="new-password"
            placeholder="Repita a nova senha"
            disabled={saving}
          />
        </form>
      </div>

      <div className={styles.password_article_footer_between}>
        <div>
          {savedMessage && (
            <p role="status" className={styles.password_status}>
              {savedMessage}
            </p>
          )}
          {errorMessage && (
            <p role="alert" className={styles.password_error}>
              {errorMessage}
            </p>
          )}
          {!savedMessage && !errorMessage && (
            <p className={styles.password_article_p}>
              Use de 8 a 72 caracteres, com letra, número e caractere especial.
            </p>
          )}
        </div>
        <PrimaryButton type="submit" form={formId} disabled={saving}>
          {saving ? <ButtonSpinner /> : ""}
          {saving ? "Salvando..." : title}
        </PrimaryButton>
      </div>
    </article>
  );
}
