"use client";

import { Conjugation } from "@/types/gules-table-types";
import { useGules } from "@/providers/gules-provider";
import type { GulesPronoun } from "@/providers/gules-provider";
import styles from "./gules.module.css";
import { nw } from "gules";
import { useState } from "react";

type CanonicalType = "canonical1" | "canonical2";

export default function GulesHeader({
  conj,
  canonical,
}: {
  conj: Conjugation;
  canonical: CanonicalType;
}) {
  const { activePronoun, setActivePronoun } = useGules();

  const [isSeManuallyActive, setIsSeManuallyActive] = useState(false);

  const conjugations = conj[canonical];

  const isOnlyReflexive =
    conj.only_reflexive[0] ||
    (canonical === "canonical2" && conjugations.inf.p3.includes("doer"));

  const isSeActive = isOnlyReflexive || isSeManuallyActive;

  const handlePronounClick = (pronoun: GulesPronoun) => {
    setActivePronoun(pronoun);
  };

  const handleSeClick = () => {
    if (!isOnlyReflexive) {
      setIsSeManuallyActive((prev) => !prev);
    }
  };

  return (
    <section>
      <div className={styles.gules_table_table_tabs}>
        <div className={styles.gules_table_table_tabs_pronouns_container}>
          {(["ela", "elu", "ele"] as const).map((pronoun) => (
            <button
              key={pronoun}
              className={`${styles.gules_table_table_tabs_pronouns_button} ${
                activePronoun === pronoun ? styles.active : styles.inactive
              }`}
              onClick={() => handlePronounClick(pronoun)}
            >
              {pronoun}
            </button>
          ))}
        </div>

        <div className={styles.gules_table_table_tabs_se_container}>
          <button
            className={`${styles.gules_table_table_tabs_se_button} ${
              isSeActive ? styles.active : styles.inactive
            }`}
            onClick={handleSeClick}
          >
            -se
          </button>
        </div>
      </div>

      <div>
        <strong>Infinitivo: </strong>
        <span>
          {Array.isArray(conjugations.inf.p3)
            ? conjugations.inf.p3
                .filter((item) => item !== null)
                .map((item) =>
                  isSeActive && item !== "---" ? `${nw(item)}-se` : nw(item),
                )
                .join(" / ")
            : nw(conjugations.inf.p3[0]) +
              (isSeActive && conjugations.inf.p3[0] !== "---" ? "-se" : "")}
        </span>
      </div>

      <div>
        <strong>Gerúndio: </strong>
        <span>
          {Array.isArray(conjugations.gd.n)
            ? conjugations.gd.n
                .filter((item) => item !== null)
                .map((item) =>
                  isSeActive && item !== "---" ? `${nw(item)}-se` : nw(item),
                )
                .join(" / ")
            : nw(conjugations.gd.n[0]) +
              (isSeActive && conjugations.inf.p3[0] !== "---" ? "-se" : "")}
        </span>
      </div>

      <div>
        <strong>Particípio: </strong>
        <span>
          {Array.isArray(conjugations.pa.n)
            ? conjugations.pa.n
                .filter((item) => item !== null)
                .map((item) =>
                  isSeActive && item !== "---" ? `se ${nw(item)}` : nw(item),
                )
                .join(" / ")
            : (isSeActive && conjugations.inf.p3[0] !== "---" ? "se " : "") +
              nw(conjugations.pa.n[0])}
        </span>
      </div>
    </section>
  );
}
