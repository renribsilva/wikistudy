"use client";

import styles from "./buttons.module.css";

export type ButtonSpinnerProps = {
  className?: string;
};

export default function ButtonSpinner({ className = "" }: ButtonSpinnerProps) {
  return (
    <div className={styles.button_spinner_wrapper}>
      <span
        aria-hidden="true"
        className={`${styles.button_spinner} ${className}`.trim()}
      />
    </div>
  );
}
