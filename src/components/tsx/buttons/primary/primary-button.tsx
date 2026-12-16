"use client";

import type { ButtonHTMLAttributes } from "react";
import styles from "./primary.module.css";

interface PrimaryButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
}

export default function PrimaryButton({
  children,
  className,
  type = "button",
  ...props
}: PrimaryButtonProps) {
  return (
    <button
      type={type}
      {...props}
      className={`${styles.primary_button} ${className ?? ""}`}
    >
      {children}
    </button>
  );
}
