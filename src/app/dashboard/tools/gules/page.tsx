"use client";

import GulesSearch from "@/components/tsx/routes/dashboard/tools/gules/gules-search";
import GulesTable from "@/components/tsx/routes/dashboard/tools/gules/gules-table";
import { useGulesReactFlow } from "@/hooks/use-gules-react-flow";
import { useGules } from "@/providers/gules-provider";
import styles from "./gules.module.css";
import GulesHeader from "@/components/tsx/routes/dashboard/tools/gules/gules-header";

export default function GulesPage() {
  const { loading: dataLoading, error: dataError } = useGules();
  const { result, loading, error, processEnter } = useGulesReactFlow();

  const conjugations =
    result && result.status !== "not_found"
      ? result.conjugation.conjugations
      : null;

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

      <div className={styles.tools_page_result}>
        {error && (
          <p
            className={`${styles.tools_page_message} ${styles.tools_page_error}`}
            role="alert"
          >
            Não foi possível processar a pesquisa.
          </p>
        )}
      </div>

      {result?.status === "not_found" && (
        <div className={styles.tools_page_result}>
          <p className={styles.tools_page_verb_title}>Verbo não encontrado</p>

          {result.reason === "empty" && (
            <p className={styles.tools_page_error}>
              Digite um verbo para pesquisar.
            </p>
          )}

          {result.reason === "too_long" && (
            <p className={styles.tools_page_error}>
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
          <div>
            <GulesHeader conj={conjugations} />
          </div>
          <div>
            <GulesTable conj={conjugations} />
          </div>
        </div>
      )}
    </section>
  );
}
