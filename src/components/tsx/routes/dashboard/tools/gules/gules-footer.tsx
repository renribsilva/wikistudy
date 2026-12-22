import { useState } from "react";
import { useGulesReactFlow } from "@/hooks/use-gules-react-flow";
import styles from "./gules.module.css";

export default function GulesFooter() {
  const { result } = useGulesReactFlow();
  const [reviewStatus, setReviewStatus] = useState<
    "idle" | "sending" | "success" | "error"
  >("idle");
  const [reviewError, setReviewError] = useState("");

  const propOfVerb =
    result && result.status !== "not_found"
      ? result.conjugation.propOfVerb
      : null;

  const verb =
    result && result.status !== "not_found"
      ? result.originalVerb?.findedWord
      : null;

  const handleReviewVerb = async () => {
    if (!verb || reviewStatus === "sending") return;

    setReviewStatus("sending");
    setReviewError("");

    try {
      const response = await fetch("/api/gules/review-verb", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ verb }),
      });

      const data: { error?: string } = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? "Não foi possível enviar a sinalização.");
      }

      setReviewStatus("success");
    } catch (error) {
      setReviewError(
        error instanceof Error
          ? error.message
          : "Não foi possível enviar a sinalização.",
      );
      setReviewStatus("error");
    }
  };

  return (
    <section className={styles.gules_footer}>
      <div className={styles.gules_footer_grid}>
        <div className={styles.gules_footer_section}>
          <strong className={styles.gules_footer_title}>Aviso</strong>
          <p className={styles.gules_footer_text}>
            Este conjugador usa a lista do corretor ortográfico do libreOffice
            como base de vocábulos, uma fonte <strong>não oficial</strong> de
            palavras da Língua Portuguesa no Brasil.
          </p>
        </div>

        <div className={styles.gules_footer_section}>
          <strong className={styles.gules_footer_title}>Destaques</strong>
          <p className={styles.gules_footer_text}>
            As flexões verbais destacadas com * são formas irregulares,
            regulares com alguma modificação ou abundantes.
          </p>
        </div>

        <div className={styles.gules_footer_section}>
          <strong className={styles.gules_footer_title}>
            Conjugação relfexiva
          </strong>
          <p className={styles.gules_footer_text}>
            Este conjugador não distingue verbos reflexivos de não reflexivos.
            Portanto, em nome da licença poética a que todos nós temos direito,
            fica a critério do visitante acionar a conjugação reflexiva (-se)
            quando assim quiser, exceto quando a conjugação reflexiva for
            obrigatória para verbos pronominais.
          </p>
        </div>

        <div className={styles.gules_footer_section}>
          <strong className={styles.gules_footer_title}>Sobre erros</strong>
          <p className={styles.gules_footer_text}>
            Este conjugador pode apresentar erros, não obstante todos os
            esforços para que eles não ocorram. Se isso acontecer, você pode
            ajudar, clicando no botão abaixo para notificar um administrador.
          </p>

          {verb && (
            <div className={styles.gules_footer_review}>
              {reviewStatus === "success" ? (
                <p className={styles.gules_footer_review_message} role="status">
                  Obrigado por ajudar a melhorar o Gules!
                </p>
              ) : (
                <>
                  <button
                    type="button"
                    className={styles.gules_footer_review_button}
                    onClick={handleReviewVerb}
                    disabled={reviewStatus === "sending"}
                  >
                    {reviewStatus === "sending" ? "Enviando..." : "Notificar erro"}
                  </button>

                  {reviewStatus === "error" && (
                    <p className={styles.gules_footer_review_message} role="alert">
                      {reviewError}
                    </p>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        <div className={styles.gules_footer_section}>
          <strong className={styles.gules_footer_title}>Referências</strong>

          {propOfVerb?.note_ref && (
            <div className={styles.gules_footer_references}>
              {Object.entries(propOfVerb.note_ref).map(([key, sources]) => (
                <div key={key}>
                  {sources.map((source) => (
                    <p
                      key={`${key}-${source}`}
                      className={styles.gules_footer_reference}
                    >
                      <sup>{key}</sup> {source}
                    </p>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
