"use client";

import { Conjugation } from "@/types/gules-table-types";
import { useGules } from "@/providers/gules-provider";
import type { GulesPronoun } from "@/providers/gules-provider";
import styles from "./gules.module.css";
import { nw } from "gules";
import { useGulesReactFlow } from "@/hooks/use-gules-react-flow";

export default function GulesHeader({ conj }: { conj: Conjugation }) {
  const {
    activePronoun,
    setActivePronoun,
    isSeManuallyActive,
    setIsSeManuallyActive,
    isAuthenticated,
  } = useGules();
  const { result } = useGulesReactFlow();
  const { canonical, setCanonical } = useGules();
  const conjugations = conj[canonical];

  const propOfVerb =
    result && result.status !== "not_found"
      ? result.conjugation.propOfVerb
      : null;

  const isOnlyReflexive =
    conj.only_reflexive[0] ||
    (canonical === "canonical2" && conjugations.inf.p3.includes("doer"));

  const hasSecondCanonical =
    result?.conjugation?.conjugations?.multiple_conj[0] === true &&
    result?.conjugation?.conjugations?.canonical2 !== null;

  const isSeActive = isOnlyReflexive || isSeManuallyActive;

  const handlePronounClick = async (pronoun: GulesPronoun) => {
    const previousPronoun = activePronoun;
    setActivePronoun(pronoun);
    if (!isAuthenticated || pronoun === previousPronoun) {
      return;
    }
    try {
      const response = await fetch("/api/gules/preferences", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ pronoun }),
      });
      if (!response.ok) {
        throw new Error("Não foi possível salvar a preferência.");
      }
    } catch (error) {
      console.error("Erro ao salvar preferência do Gules:", error);
      setActivePronoun(previousPronoun);
    }
  };

  const handleSeClick = () => {
    if (!isOnlyReflexive) {
      setIsSeManuallyActive((prev) => !prev);
    }
  };

  return (
    <section>
      {result.originalVerb?.findedWord && (
        <h1 className={styles.gules_table_header_h1}>
          <span className={styles.gules_table_header_title_verb}>Verbo</span>{" "}
          {result.originalVerb.findedWord}
        </h1>
      )}

      {propOfVerb && (
        <div className={styles.gules_table_header_verb_notes}>
          {propOfVerb.note_plain.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </div>
      )}
      <div>
        <strong>Infinitivo: </strong>
        <span className={styles.gules_table_header_nominal_form}>
          {Array.isArray(conjugations.inf.p3)
            ? conjugations.inf.p3
                .filter((item: string) => item !== null)
                .map((item: string) =>
                  isSeActive && item !== "---" ? `${nw(item)}-se` : nw(item),
                )
                .join(" / ")
            : nw(conjugations.inf.p3[0]) +
              (isSeActive && conjugations.inf.p3[0] !== "---" ? "-se" : "")}
        </span>
      </div>

      <div>
        <strong>Gerúndio: </strong>
        <span className={styles.gules_table_header_nominal_form}>
          {Array.isArray(conjugations.gd.n)
            ? conjugations.gd.n
                .filter((item: string) => item !== null)
                .map((item: string) =>
                  isSeActive && item !== "---" ? `${nw(item)}-se` : nw(item),
                )
                .join(" / ")
            : nw(conjugations.gd.n[0]) +
              (isSeActive && conjugations.inf.p3[0] !== "---" ? "-se" : "")}
        </span>
      </div>

      <div>
        <strong>Particípio: </strong>
        <span className={styles.gules_table_header_nominal_form}>
          {Array.isArray(conjugations.pa.n)
            ? conjugations.pa.n
                .filter((item: string) => item !== null)
                .map((item: string) =>
                  isSeActive && item !== "---" ? `se ${nw(item)}` : nw(item),
                )
                .join(" / ")
            : (isSeActive && conjugations.inf.p3[0] !== "---" ? "se " : "") +
              nw(conjugations.pa.n[0])}
        </span>
      </div>

      <div className={styles.gules_table_header_tabs}>
        <div className={styles.gules_table_header_tabs_pronouns_container}>
          {(["ela", "elu", "ele"] as const).map((pronoun) => (
            <button
              key={pronoun}
              className={`${styles.gules_table_header_tabs_pronouns_button} ${
                activePronoun === pronoun ? styles.active : styles.inactive
              }`}
              onClick={() => handlePronounClick(pronoun)}
            >
              {pronoun}
            </button>
          ))}
        </div>

        <div className={styles.gules_table_header_tabs_se_container}>
          <button
            className={`${styles.gules_table_header_tabs_se_button} ${
              isSeActive ? styles.active : styles.inactive
            }`}
            onClick={handleSeClick}
          >
            -se
          </button>
        </div>
      </div>
      <div className={styles.gules_table_header_tabs_mult_container}>
        {hasSecondCanonical && (
          <div className={styles.gules_table_header_canonical_selector}>
            <button
              type="button"
              className={styles.gules_table_header_tabs_mult_button}
              aria-pressed={canonical === "canonical1"}
              onClick={() => setCanonical("canonical1")}
            >
              Conjugação 1
            </button>

            <button
              type="button"
              className={styles.gules_table_header_tabs_mult_button}
              aria-pressed={canonical === "canonical2"}
              onClick={() => setCanonical("canonical2")}
            >
              Conjugação 2
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
