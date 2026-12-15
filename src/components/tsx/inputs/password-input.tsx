"use client";

import Visibility from "@/components/svg/inputs/visibility";
import VisibilityOff from "@/components/svg/inputs/visibility-off";
import { useState, type ChangeEventHandler } from "react";
import PrimaryInput from "./primary/primary-input";
import styles from "./inputs.module.css";

/**
 * Atributos que pedem a gerenciadores de senha (1Password, Bitwarden,
 * LastPass) que não preencham o campo.
 */
const NO_PASSWORD_MANAGER_ATTRS = {
  "data-1p-ignore": "true",
  "data-bwignore": "true",
  "data-lpignore": "true",
  "data-form-type": "other",
} as const;

type PasswordInputProps = {
  id: string;
  name?: string;
  autoComplete?: string;
  /**
   * Impede o preenchimento automático (navegador e gerenciadores de senha).
   * Use em confirmações de ação perigosa, em que a senha deve ser digitada.
   * Ignora `autoComplete`: o navegador respeita `new-password`, mas costuma
   * ignorar `off` em campos de senha.
   */
  noAutofill?: boolean;
  /** Torna o campo controlado. */
  value?: string;
  onChange?: ChangeEventHandler<HTMLInputElement>;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  inputClassName?: string;
  wrapperClassName?: string;
  toggleClassName?: string;
};

export function PasswordInput({
  id,
  name,
  autoComplete,
  noAutofill = false,
  value,
  onChange,
  required,
  disabled,
  placeholder,
  inputClassName = "",
  wrapperClassName = "",
  toggleClassName = "",
}: PasswordInputProps) {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <div
      className={`${styles.inputs_password_wrapper} ${wrapperClassName}`.trim()}
    >
      <PrimaryInput
        id={id}
        name={name}
        type={showPassword ? "text" : "password"}
        autoComplete={noAutofill ? "new-password" : autoComplete}
        {...(noAutofill ? NO_PASSWORD_MANAGER_ATTRS : {})}
        {...(value !== undefined ? { value } : {})}
        onChange={onChange}
        required={required}
        disabled={disabled}
        placeholder={placeholder}
        className={`${styles.inputs_password_input} ${inputClassName}`.trim()}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => setShowPassword((prev) => !prev)}
        aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
        aria-pressed={showPassword}
        className={`${styles.inputs_password_toggle} ${toggleClassName}`.trim()}
      >
        {showPassword ? (
          <Visibility width="20px" height="20px" />
        ) : (
          <VisibilityOff width="20px" height="20px" />
        )}
      </button>
    </div>
  );
}
