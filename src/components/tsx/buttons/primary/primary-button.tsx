"use client";

import type { ButtonHTMLAttributes } from "react";
import styles from "./primary.module.css";

interface PrimaryButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
}

export default function PrimaryButton({
  children,
  className = "",
  ...props
}: PrimaryButtonProps) {
  return (
    <button
      {...props}
      className={`${styles.primary_button} ${className}`.trim()}
    >
      {children}
    </button>
  );
}
