"use client";

import type { InputHTMLAttributes } from "react";
import styles from "./primary.module.css";

export type InputPrimaryProps = InputHTMLAttributes<HTMLInputElement>;

export default function PrimaryInput({
  className = "",
  type = "text",
  ...props
}: InputPrimaryProps) {
  return (
    <input
      type={type}
      className={`${styles.primary_input} ${className}`.trim()}
      {...props}
    />
  );
}
