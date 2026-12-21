"use client";

import { useState } from "react";
import GulesSearch from "@/components/tsx/routes/dashboard/tools/gules/gules-search";
import GulesTable from "@/components/tsx/routes/dashboard/tools/gules/gules-table";
import { useGulesReactFlow } from "@/hooks/use-gules-react-flow";
import { useGules } from "@/providers/gules-provider";
import styles from "./gules.module.css";

export default function GulesPage() {
  const { loading: dataLoading, error: dataError } = useGules();
  const { result, loading, error, processEnter } = useGulesReactFlow();
  const [canonical, setCanonical] = useState<"canonical1" | "canonical2">(
    "canonical1",
  );

  const conjugations =
    result && result.status !== "not_found"
      ? result.conjugation.conjugations
      : null;

  const propOfVerb =
    result && result.status !== "not_found"
      ? result.conjugation.propOfVerb
      : null;

  const hasSecondCanonical =
    conjugations?.multiple_conj[0] === true && conjugations.canonical2 !== null;

  if (dataLoading) {
    return <p className={styles.message}>Carregando dados do Gules...</p>;
  }

  if (dataError) {
    return (
      <p className={`${styles.message} ${styles.error}`}>
        Não foi possível carregar os dados do Gules.
      </p>
    );
  }

  return (
    <main className={styles.page}>
      <div className={styles.searchArea}>
        <GulesSearch onSearchAction={processEnter} loading={loading} />
      </div>

      {error && (
        <p className={`${styles.message} ${styles.error}`} role="alert">
          Não foi possível processar a pesquisa.
        </p>
      )}

      {result?.status === "not_found" && (
        <section className={styles.result}>
          <p className={styles.verbTitle}>Verbo não encontrado</p>

          {result.reason === "empty" && (
            <p className={styles.message}>Digite um verbo para pesquisar.</p>
          )}

          {result.reason === "too_long" && (
            <p className={styles.message}>
              A entrada ultrapassa o limite permitido.
            </p>
          )}

          {result.similarVerbs.length > 0 && (
            <div>
              <p className={styles.message}>Você quis dizer:</p>

              <div className={styles.suggestions}>
                {result.similarVerbs.map((verb) => (
                  <button
                    key={verb}
                    type="button"
                    className={styles.suggestionButton}
                    onClick={() => processEnter(verb)}
                  >
                    {verb}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {result && result.status !== "not_found" && (
        <section className={styles.result}>
          <h2 className={styles.verbTitle}>
            {result.originalVerb?.findedWord ??
              result.variationVerb?.findedWord}
          </h2>
          {propOfVerb && (
            <div className={styles.verbNotes}>
              {propOfVerb.note_plain.map((note) => (
                <p key={note}>{note}</p>
              ))}
            </div>
          )}
          {hasSecondCanonical && (
            <div className={styles.canonicalSelector}>
              <button
                type="button"
                className={styles.canonicalButton}
                aria-pressed={canonical === "canonical1"}
                onClick={() => setCanonical("canonical1")}
              >
                Conjugação 1
              </button>

              <button
                type="button"
                className={styles.canonicalButton}
                aria-pressed={canonical === "canonical2"}
                onClick={() => setCanonical("canonical2")}
              >
                Conjugação 2
              </button>
            </div>
          )}
          <GulesTable
            conj={conjugations}
            canonical={hasSecondCanonical ? canonical : "canonical1"}
          />
          {propOfVerb?.note_ref &&
            Object.entries(propOfVerb.note_ref).map(([key, sources]) => (
              <div key={key}>
                {sources.map((source) => (
                  <p key={`${key}-${source}`}>
                    <sup>{key}</sup> {source}
                  </p>
                ))}
              </div>
            ))}
        </section>
      )}
    </main>
  );
}
