import type { MouseEvent } from "react";
import type { VerbeteCompleto } from "@/app/lib/wiktionary/types";
import styles from "./wiktionary.module.css";
import Hide from "@/components/svg/gules/hide";

type WiktionaryResultProps = {
  result: VerbeteCompleto;
  isAdmin: boolean;
  onSearchAction: (word: string) => Promise<void>;
  onHideSectionAction: (name: string) => Promise<void>;
};

export default function WiktionaryResult({
  result,
  isAdmin,
  onSearchAction,
  onHideSectionAction,
}: WiktionaryResultProps) {
  function handleContentClick(event: MouseEvent<HTMLDivElement>) {
    if (!(event.target instanceof Element)) return;

    const link = event.target.closest("a");

    if (!link) return;

    const href = link.getAttribute("href");

    if (!href || href.startsWith("#")) return;

    let url: URL;

    try {
      url = new URL(href, "https://pt.wiktionary.org");
    } catch {
      return;
    }

    if (
      url.hostname !== "pt.wiktionary.org" ||
      !url.pathname.startsWith("/wiki/")
    ) {
      return;
    }

    event.preventDefault();

    const palavra = decodeURIComponent(
      url.pathname.slice("/wiki/".length),
    ).replace(/_/g, " ");

    if (palavra) {
      void onSearchAction(palavra);
    }
  }

  if (!result.encontrada) {
    return (
      <section className={styles.wiktionary_result}>
        <h2>{result.palavra || "Verbete não encontrado"}</h2>

        <p role="status">
          {result.erro || "Não foi possível encontrar este verbete."}
        </p>
      </section>
    );
  }

  return (
    <article className={styles.wiktionary_result}>
      {result.secoes.length > 0 ? (
        <div className={styles.wiktionary_sections}>
          {result.secoes.map((secao) => (
            <section
              key={`${secao.indice}-${secao.ancora}`}
              id={secao.ancora || undefined}
              className={styles.wiktionary_section}
            >
              <div className={styles.wiktionary_section_header}>
                <h3>{secao.titulo}</h3>

                {isAdmin && (
                  <button
                    type="button"
                    className={styles.wiktionary_section_hide}
                    aria-label={`Ocultar seção ${secao.titulo}`}
                    title="Ocultar seção"
                    onClick={() => {
                      void onHideSectionAction(secao.titulo);
                    }}
                  >
                    <Hide />
                  </button>
                )}
              </div>

              <div
                className={styles.wiktionary_content}
                onClick={handleContentClick}
                // eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml
                dangerouslySetInnerHTML={{
                  __html: secao.html,
                }}
              />
            </section>
          ))}
        </div>
      ) : (
        <p role="status">Nenhuma seção foi encontrada para este verbete.</p>
      )}

      {result.erro && <p role="status">{result.erro}</p>}
    </article>
  );
}
