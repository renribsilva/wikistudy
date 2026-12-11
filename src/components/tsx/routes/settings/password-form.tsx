"use client";

import { useState, type SyntheticEvent } from "react";
import { useRouter } from "next/navigation";
import styles from "./settings.module.css";
import PrimaryInput from "../../buttons/primary/primary-input";
import PrimaryButton from "../../buttons/primary/primary-button";
import ButtonSpinner from "../../snacks/button-spiner";

interface PasswordFormCardProps {
  hasPassword: boolean;
  emailVerified: boolean;
  onSave: (input: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) => Promise<{ ok: boolean; error?: string }>;
}

export function PasswordFormCard({
  hasPassword,
  emailVerified,
  onSave,
}: PasswordFormCardProps) {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  const title = hasPassword ? "Alterar senha" : "Definir senha";

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSavedMessage(null);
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

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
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
    <section aria-label={title} className={styles.name_card}>
      <h2 className={styles.name_heading}>{title}</h2>
      <p className={styles.name_description}>
        {hasPassword
          ? "Informe a senha atual e escolha uma nova."
          : "Sua conta entra pelo Google. Defina uma senha para também entrar com e-mail e senha."}
      </p>

      {!emailVerified ? (
        <p className={styles.name_status}>
          Confirme seu e-mail para {hasPassword ? "alterar" : "definir"} a
          senha.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className={styles.name_form}>
          {hasPassword && (
            <PrimaryInput
              type="password"
              autoComplete="current-password"
              placeholder="Senha atual"
              aria-label="Senha atual"
              value={currentPassword}
              disabled={saving}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          )}
          <PrimaryInput
            type="password"
            autoComplete="new-password"
            placeholder="Nova senha"
            aria-label="Nova senha"
            value={newPassword}
            disabled={saving}
            onChange={(e) => setNewPassword(e.target.value)}
          />
          <PrimaryInput
            type="password"
            autoComplete="new-password"
            placeholder="Repita a nova senha"
            aria-label="Repita a nova senha"
            value={confirmPassword}
            disabled={saving}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
          <PrimaryButton type="submit" disabled={saving}>
            {saving ? <ButtonSpinner /> : ""}
            {saving ? "Salvando..." : title}
          </PrimaryButton>
        </form>
      )}

      {savedMessage && <p className={styles.name_status}>{savedMessage}</p>}

      {errorMessage && (
        <p role="alert" className={styles.name_error}>
          {errorMessage}
        </p>
      )}
    </section>
  );
}
