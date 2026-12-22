"use client";

import { useState } from "react";
import GulesSearch from "@/components/tsx/routes/dashboard/tools/gules/gules-search";
import GulesTable from "@/components/tsx/routes/dashboard/tools/gules/gules-table";
import { useGulesReactFlow } from "@/hooks/use-gules-react-flow";
import { useGules } from "@/providers/gules-provider";
import styles from "./gules.module.css";
import GulesHeader from "@/components/tsx/routes/dashboard/tools/gules/gules-header";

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
    return null;
  }

  if (dataError) {
    return (
      <p className={`${styles.tools_page_message} ${styles.tools_page_error}`}>
        Não foi possível carregar os dados do Gules.
      </p>
    );
  }

  return (
    <section className={styles.tools_page_container}>
      <div className={styles.tools_page_search_area}>
        <GulesSearch onSearchAction={processEnter} loading={loading} />
      </div>

      {error && (
        <p
          className={`${styles.tools_page_message} ${styles.tools_page_error}`}
          role="alert"
        >
          Não foi possível processar a pesquisa.
        </p>
      )}

      {result?.status === "not_found" && (
        <div className={styles.tools_page_result}>
          <p className={styles.tools_page_verb_title}>Verbo não encontrado</p>

          {result.reason === "empty" && (
            <p className={styles.tools_page_message}>
              Digite um verbo para pesquisar.
            </p>
          )}

          {result.reason === "too_long" && (
            <p className={styles.tools_page_message}>
              A entrada ultrapassa o limite permitido.
            </p>
          )}

          {result.similarVerbs.length > 0 && (
            <div>
              <p className={styles.tools_page_message}>Você quis dizer:</p>

              <div className={styles.tools_page_suggestions}>
                {result.similarVerbs.map((verb) => (
                  <button
                    key={verb}
                    type="button"
                    className={styles.tools_page_suggestion_button}
                    onClick={() => processEnter(verb)}
                  >
                    {verb}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {result && result.status !== "not_found" && (
        <div className={styles.tools_page_result}>
          {result.originalVerb?.findedWord && (
            <h2 className={styles.tools_page_verb_title}>
              <span className={styles.tools_page_title_verb}>Verbo</span>{" "}
              {result.originalVerb.findedWord}
            </h2>
          )}

          {propOfVerb && (
            <div className={styles.tools_page_verb_notes}>
              {propOfVerb.note_plain.map((note) => (
                <p key={note}>{note}</p>
              ))}
            </div>
          )}

          {hasSecondCanonical && (
            <div className={styles.tools_page_canonical_selector}>
              <button
                type="button"
                className={styles.tools_page_canonical_button}
                aria-pressed={canonical === "canonical1"}
                onClick={() => setCanonical("canonical1")}
              >
                Conjugação 1
              </button>

              <button
                type="button"
                className={styles.tools_page_canonical_button}
                aria-pressed={canonical === "canonical2"}
                onClick={() => setCanonical("canonical2")}
              >
                Conjugação 2
              </button>
            </div>
          )}
          <GulesHeader
            conj={conjugations}
            canonical={hasSecondCanonical ? canonical : "canonical1"}
          />
          <GulesTable
            conj={conjugations}
            canonical={hasSecondCanonical ? canonical : "canonical1"}
          />
        </div>
      )}
    </section>
  );
}
