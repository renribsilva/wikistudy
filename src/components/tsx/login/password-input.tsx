"use client";

import Visibility from "@/components/svg/inputs/visibility";
import VisibilityOff from "@/components/svg/inputs/visibility-off";
import PrimaryInput from "@/components/tsx/primary/primary-input";
import { useState } from "react";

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
  inputClassName,
  wrapperClassName,
  toggleClassName,
}: PasswordInputProps) {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <div className={wrapperClassName}>
      <PrimaryInput
        id={id}
        name={name}
        type={showPassword ? "text" : "password"}
        autoComplete={autoComplete}
        required={required}
        disabled={disabled}
        placeholder={placeholder}
        className={inputClassName}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => setShowPassword((prev) => !prev)}
        aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
        aria-pressed={showPassword}
        className={toggleClassName}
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
