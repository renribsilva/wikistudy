"use client";

import { useState } from "react";

import type { VerbeteCompleto } from "@/app/lib/wiktionary/types";

import styles from "./wiktionary.module.css";
import WiktionarySearch from "@/components/tsx/routes/dashboard/tools/wiktionary/wiktionary-search";
import WiktionaryResult from "@/components/tsx/routes/dashboard/tools/wiktionary/wiktionary-result";

type ApiError = {
  erro?: string;
  retryAfterSeconds?: number;
};

type WiktionaryClientProps = {
  isAdmin: boolean;
};

export default function WiktionaryClient({ isAdmin }: WiktionaryClientProps) {
  const [result, setResult] = useState<VerbeteCompleto | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [searchInput, setSearchInput] = useState("");

  async function processSearch(word: string) {
    const searchWord = word.trim();

    if (!searchWord) return;

    setSearchInput(searchWord);
    setLoading(true);
    setError("");
    setResult(null);

    try {
      const response = await fetch(
        `/api/wiktionary/${encodeURIComponent(searchWord)}`,
      );

      const data = await response.json();

      if (!response.ok) {
        const apiError = data as ApiError;

        if (response.status === 429) {
          setError(
            `Limite de consultas excedido. Tente novamente em ${apiError.retryAfterSeconds ?? 60} segundos.`,
          );
        } else {
          setError(apiError.erro || "Não foi possível realizar a consulta.");
        }

        return;
      }

      setResult(data as VerbeteCompleto);
    } catch {
      setError("Não foi possível conectar ao serviço. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  async function hideSection(name: string) {
    setError("");

    try {
      const response = await fetch("/api/wiktionary/hidden-sections", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name }),
      });

      const data = (await response.json()) as ApiError;

      if (!response.ok) {
        setError(data.erro || "Não foi possível ocultar a seção.");
        return;
      }

      setResult((current) => {
        if (!current) return current;

        return {
          ...current,
          secoes: current.secoes.filter((secao) => secao.titulo !== name),
        };
      });
    } catch {
      setError("Não foi possível conectar ao serviço. Tente novamente.");
    }
  }

  return (
    <section className={styles.tools_page_container}>
      <div className={styles.tools_page_search_area}>
        <WiktionarySearch
          input={searchInput}
          onInputChangeAction={setSearchInput}
          onSearchAction={processSearch}
          loading={loading}
        />
      </div>

      {error && (
        <p
          className={`${styles.tools_page_message} ${styles.tools_page_error}`}
          role="alert"
        >
          {error}
        </p>
      )}

      {result && (
        <div className={styles.tools_page_result}>
          <WiktionaryResult
            result={result}
            isAdmin={isAdmin}
            onSearchAction={processSearch}
            onHideSectionAction={hideSection}
          />
        </div>
      )}
    </section>
  );
}
