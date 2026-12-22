"use client";

import ButtonSpinner from "@/components/tsx/snacks/button-spiner";
import styles from "./wiktionary.module.css";
import PrimaryInput from "@/components/tsx/inputs/primary/primary-input";

type WiktionarySearchProps = {
  input: string;
  onInputChangeAction: (value: string) => void;
  onSearchAction: (word: string) => Promise<void>;
  loading: boolean;
};

export default function WiktionarySearch({
  input,
  onInputChangeAction,
  onSearchAction,
  loading,
}: WiktionarySearchProps) {
  const handleSubmit = async (
    event: Parameters<NonNullable<React.ComponentProps<"form">["onSubmit"]>>[0],
  ) => {
    event.preventDefault();

    if (!input.trim() || loading) return;

    await onSearchAction(input.trim());
  };

  return (
    <form className={styles.wiktionary_search} onSubmit={handleSubmit}>
      <div className={styles.wiktionary_search_field}>
        <PrimaryInput
          type="search"
          value={input}
          onChange={(event) => onInputChangeAction(event.target.value)}
          placeholder="Digite uma palavra..."
          aria-label="Palavra para pesquisar no Wikcionário"
          disabled={loading}
          className={styles.wiktionary_search_input}
        />

        <button
          type="submit"
          disabled={loading || !input.trim()}
          className={styles.wiktionary_search_button}
        >
          {loading && <ButtonSpinner />}
          <span>{loading ? "Pesquisando..." : "Pesquisar"}</span>
        </button>
      </div>
    </form>
  );
}
