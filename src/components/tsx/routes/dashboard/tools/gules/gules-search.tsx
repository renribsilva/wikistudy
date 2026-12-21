"use client";

import { useState } from "react";
import styles from "./gules.module.css";
import PrimaryInput from "@/components/tsx/inputs/primary/primary-input";

type GulesSearchProps = {
  onSearchAction: (value: string) => Promise<void>;
  loading: boolean;
};

export default function GulesSearch({
  onSearchAction,
  loading,
}: GulesSearchProps) {
  const [input, setInput] = useState("");

  const handleSubmit = async (
    event: Parameters<NonNullable<React.ComponentProps<"form">["onSubmit"]>>[0],
  ) => {
    event.preventDefault();

    if (!input.trim() || loading) return;

    await onSearchAction(input);
  };

  return (
    <form className={styles.search} onSubmit={handleSubmit}>
      <PrimaryInput
        type="search"
        value={input}
        onChange={(event) => setInput(event.target.value)}
        placeholder="Digite um verbo..."
        aria-label="Verbo para conjugação"
        disabled={loading}
      />

      <button type="submit" disabled={loading || !input.trim()}>
        {loading ? "Pesquisando..." : "Conjugar"}
      </button>
    </form>
  );
}
