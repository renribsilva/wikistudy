"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./copy-box.module.css";
import ContentCopy from "@/components/svg/inputs/content-copy";
import Check from "@/components/svg/inputs/check";

type CopyAccountIdProps = {
  value: string;
  label?: string;
};

export function CopyAccountId({ value }: CopyAccountIdProps) {
  const [copied, setCopied] = useState(false);
  const timeoutRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);

      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
      }

      timeoutRef.current = window.setTimeout(() => {
        setCopied(false);
      }, 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className={styles.copy_id_box}>
      <code className={styles.copy_id_value}>{value}</code>
      <button
        type="button"
        onClick={handleCopy}
        aria-label={copied ? "Identificador copiado" : "Copiar identificador"}
        title={copied ? "Copiado!" : "Copiar identificador"}
        className={styles.copy_id_btn}
      >
        {copied ? (
          <Check height="20px" width="20px" />
        ) : (
          <ContentCopy height="20px" width="20px" />
        )}
      </button>
    </div>
  );
}
