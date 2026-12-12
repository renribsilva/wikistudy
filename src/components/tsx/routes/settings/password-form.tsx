"use client";

import { useState, type SyntheticEvent } from "react";
import { useRouter } from "next/navigation";
import styles from "./settings.module.css";
import PrimaryButton from "../../buttons/primary/primary-button";
import ButtonSpinner from "../../snacks/button-spiner";
import { PasswordInput } from "../../inputs/password-input";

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
    <section aria-label={title} className={styles.password_card}>
      <h2 className={styles.password_heading}>{title}</h2>
      <p className={styles.password_description}>
        {hasPassword
          ? "Informe a senha atual e escolha uma nova."
          : "Sua conta entra pelo Google. Defina uma senha para também entrar com e-mail e senha."}
      </p>

      <form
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
        <div>
          <PrimaryButton type="submit" disabled={saving}>
            {saving ? <ButtonSpinner /> : ""}
            {saving ? "Salvando..." : title}
          </PrimaryButton>
        </div>
      </form>

      {savedMessage && <p className={styles.password_status}>{savedMessage}</p>}

      {errorMessage && (
        <p role="alert" className={styles.password_error}>
          {errorMessage}
        </p>
      )}
    </section>
  );
}
