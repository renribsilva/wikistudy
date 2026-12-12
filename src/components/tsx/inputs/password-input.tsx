"use client";

import Visibility from "@/components/svg/inputs/visibility";
import VisibilityOff from "@/components/svg/inputs/visibility-off";
import { useState } from "react";
import PrimaryInput from "./primary/primary-input";
import styles from "./inputs.module.css";

type PasswordInputProps = {
  id: string;
  name: string;
  autoComplete?: string;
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
        autoComplete={autoComplete}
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
