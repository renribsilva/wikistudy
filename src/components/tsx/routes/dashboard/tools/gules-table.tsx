"use client";

import { useState } from "react";
import styles from "./components.module.css";
import { nw } from "gules";
import { Conjugation } from "@/types/gules-table-types";

type CanonicalType = "canonical1" | "canonical2";
type CanonicalForms = Conjugation[CanonicalType];
type Mode = Exclude<keyof CanonicalForms, "gd" | "pa">;
type Person = CanonicalForms[Mode];

const pronouns: Record<string, string> = {
  eu: "eu",
  tu: "tu",
  ele: "ele",
  ela: "ela",
  elu: "elu",
  nós: "nós",
  vós: "vós",
  eles: "eles",
  elas: "elas",
  elus: "elus",
};

const STORAGE_KEY = "activePronoun";
const EXPIRATION_KEY = "activePronounExpires";

function getInitialPronoun(): string {
  if (typeof window === "undefined") return "ela";

  const savedPronoun = localStorage.getItem(STORAGE_KEY);
  const expires = localStorage.getItem(EXPIRATION_KEY);

  if (!savedPronoun || !expires) return "ela";

  return Date.now() < new Date(expires).getTime() ? savedPronoun : "ela";
}

type C2utilProps = {
  X: Person;
  canonical: CanonicalForms;
  p: keyof Person;
  removeS?: boolean;
  isFut?: boolean;
  suffix?: string;
  order?: string;
};

function C2util({
  X,
  canonical,
  p,
  removeS,
  isFut,
  suffix = "",
  order,
}: C2utilProps) {
  const value = X[p].filter((item) => item !== null).map((item) => nw(item));

  const lengthX = (person: keyof Person, index: number) =>
    X[person][index].replace("*", "").length;

  const lengthW =
    canonical.ft1_ind.p1[0] !== "---"
      ? canonical.ft1_ind.p1[0].replace("*", "").length - 2
      : canonical.ft1_ind.p3[0].replace("*", "").length - 1;

  const adjustedValue = value.map((originalItem, index) => {
    let item = originalItem;

    if (removeS && (item.endsWith("s") || item.endsWith("s*"))) {
      item = item.endsWith("s*")
        ? `${item.replace("*", "").slice(0, -1)}*`
        : item.slice(0, -1);
    }

    if (suffix && item !== "") {
      if (isFut) {
        item = `${item.slice(0, lengthW)}-${suffix}-${originalItem
          .replace("*", "")
          .slice(lengthW - lengthX(p, index))}`;
      } else if (order === "ênclise") {
        item = `${item}-${suffix}`;
      } else {
        item = `${suffix} ${item}`;
      }
    }

    return item;
  });

  return <span>{adjustedValue.join(" / ")}</span>;
}

type C1WrapperProps = {
  X: Person;
  p: keyof Person;
  adv: string;
};

function C1Wrapper({ X, p, adv }: C1WrapperProps) {
  return (
    <span className={styles.adv}>
      {Array.isArray(X[p]) && X[p][0] !== "---" ? adv : ""}
    </span>
  );
}

type C2WrapperProps = {
  X: Person;
  canonical: CanonicalForms;
  p: keyof Person;
  isSeActive: boolean;
  isValid: boolean;
  isIndicativo: boolean;
  isFutPres: boolean;
  isFutPret: boolean;
  isSubjuntivo: boolean;
  isNegative: boolean;
  suffix?: string;
  removeS?: boolean;
};

function C2Wrapper({
  X,
  canonical,
  p,
  isSeActive,
  isValid,
  isIndicativo,
  isFutPres,
  isFutPret,
  isSubjuntivo,
  isNegative,
  suffix,
  removeS,
}: C2WrapperProps) {
  if (!isSeActive || !isValid) {
    return <C2util X={X} canonical={canonical} p={p} />;
  }

  if (isIndicativo && (isFutPres || isFutPret)) {
    return (
      <C2util
        X={X}
        canonical={canonical}
        p={p}
        isFut={true}
        suffix={suffix}
        removeS={removeS}
      />
    );
  }

  if (isSubjuntivo) {
    return <C2util X={X} canonical={canonical} p={p} suffix={suffix} />;
  }

  if (isNegative) {
    return (
      <C2util
        X={X}
        canonical={canonical}
        p={p}
        suffix={suffix}
        removeS={removeS}
      />
    );
  }

  return (
    <C2util
      X={X}
      canonical={canonical}
      p={p}
      suffix={suffix}
      order="ênclise"
      removeS={removeS}
    />
  );
}

type C3WrapperProps = {
  X: Person;
  p: keyof Person;
  q: string;
};

function C3Wrapper({ X, p, q }: C3WrapperProps) {
  return (
    <span className={styles.pronouns}>
      {Array.isArray(X[p]) && X[p][0] !== "---" ? pronouns[q] : ""}
    </span>
  );
}

type LineProps = {
  X: Person;
  canonical: CanonicalForms;
  p: keyof Person;
  q: string;
  adv: string;
  isSeActive: boolean;
  isValid: boolean;
  isIndicativo: boolean;
  isFutPres: boolean;
  isFutPret: boolean;
  isSubjuntivo: boolean;
  isNegative: boolean;
  suffix?: string;
  removeS?: boolean;
  order: number;
};

function Line({
  X,
  canonical,
  p,
  q,
  adv,
  isSeActive,
  isValid,
  isIndicativo,
  isFutPres,
  isFutPret,
  isSubjuntivo,
  isNegative,
  suffix,
  removeS,
  order,
}: LineProps) {
  if (order !== 1 && order !== 2) return null;

  return (
    <div>
      <C1Wrapper X={X} p={p} adv={adv} />

      {order === 1 ? (
        <>
          {" "}
          <C2Wrapper
            X={X}
            canonical={canonical}
            p={p}
            isSeActive={isSeActive}
            isValid={isValid}
            isIndicativo={isIndicativo}
            isFutPres={isFutPres}
            isFutPret={isFutPret}
            isSubjuntivo={isSubjuntivo}
            isNegative={isNegative}
            suffix={suffix}
            removeS={removeS}
          />{" "}
          <C3Wrapper X={X} p={p} q={q} />
        </>
      ) : (
        <>
          {" "}
          <C3Wrapper X={X} p={p} q={q} />{" "}
          <C2Wrapper
            X={X}
            canonical={canonical}
            p={p}
            isSeActive={isSeActive}
            isValid={isValid}
            isIndicativo={isIndicativo}
            isFutPres={isFutPres}
            isFutPret={isFutPret}
            isSubjuntivo={isSubjuntivo}
            isNegative={isNegative}
            suffix={suffix}
            removeS={removeS}
          />
        </>
      )}
    </div>
  );
}

type BlockProps = {
  adv: string;
  ten: string;
  canonical: CanonicalForms;
  mod: Mode;
  modext: string;
  activePronoun: string;
  isSeActive: boolean;
};

function Block({
  adv,
  ten,
  canonical,
  mod,
  modext,
  activePronoun,
  isSeActive,
}: BlockProps) {
  const X = canonical[mod];

  const isAfirmative = ten === "Afirmativo";
  const isNegative = ten === "Negativo";
  const isInfinitive = ten === "Pessoal";
  const isFutPres = ten === "Futuro do Presente";
  const isFutPret = ten === "Futuro do Pretérito";
  const isIndicativo = modext === "Indicativo";
  const isSubjuntivo = modext === "Subjuntivo";

  const isValid = (p: keyof Person) => X[p][0] !== "---";

  const renderLine = (
    p: keyof Person,
    q: string,
    order: number,
    suffix?: string,
    removeS?: boolean,
  ) => (
    <Line
      X={X}
      canonical={canonical}
      p={p}
      q={q}
      adv={adv}
      isSeActive={isSeActive}
      isValid={isValid(p)}
      isIndicativo={isIndicativo}
      isFutPres={isFutPres}
      isFutPret={isFutPret}
      isSubjuntivo={isSubjuntivo}
      isNegative={isNegative}
      suffix={suffix}
      removeS={removeS}
      order={order}
    />
  );

  return (
    <div className={styles.col}>
      <div className={styles.ten}>{ten}</div>

      {isNegative ? (
        <>
          <div>{nw(X.p1[0])}</div>

          {renderLine("p2", "tu", 1, "te")}
          {renderLine("p3", activePronoun, 1, "se")}
          {renderLine("p4", "nós", 1, "nos")}
          {renderLine("p5", "vós", 1, "vos")}
          {renderLine("p6", `${activePronoun}s`, 1, "se")}
        </>
      ) : isAfirmative ? (
        <>
          {renderLine("p1", "eu", 1)}
          {renderLine("p2", "tu", 1, "te")}
          {renderLine("p3", activePronoun, 1, "se")}
          {renderLine("p4", "nós", 1, "nos", true)}
          {renderLine("p5", "vós", 1, "vos")}
          {renderLine("p6", `${activePronoun}s`, 1, "se")}
        </>
      ) : isInfinitive ? (
        <>
          {renderLine("p1", "eu", 1, "me")}
          {renderLine("p2", "tu", 1, "te")}
          {renderLine("p3", activePronoun, 1, "se")}
          {renderLine("p4", "nós", 1, "nos", true)}
          {renderLine("p5", "vós", 1, "vos")}
          {renderLine("p6", `${activePronoun}s`, 1, "se")}
        </>
      ) : (
        <>
          {renderLine("p1", "eu", 2, "me")}
          {renderLine("p2", "tu", 2, "te")}
          {renderLine("p3", activePronoun, 2, "se")}
          {renderLine("p4", "nós", 2, "nos", true)}
          {renderLine("p5", "vós", 2, "vos")}
          {renderLine("p6", `${activePronoun}s`, 2, "se")}
        </>
      )}
    </div>
  );
}

export default function GulesTable({
  conj,
  canonical,
}: {
  conj: Conjugation;
  canonical: CanonicalType;
}) {
  const [activePronoun, setActivePronoun] = useState<string>(getInitialPronoun);

  const [canonicalType, setCanonicalType] = useState<CanonicalType>(canonical);

  const [isSeManuallyActive, setIsSeManuallyActive] = useState(false);

  const conjugations = conj[canonicalType];

  const isOnlyReflexive =
    conj.only_reflexive[0] ||
    (canonicalType === "canonical2" && conjugations.inf.p3.includes("doer"));

  const isSeActive = isOnlyReflexive || isSeManuallyActive;
  const isMultiple = conj.multiple_conj[0];

  const handlePronounClick = (pronoun: string) => {
    setActivePronoun(pronoun);

    localStorage.setItem(STORAGE_KEY, pronoun);

    const expires = new Date();
    expires.setDate(expires.getDate() + 1);

    localStorage.setItem(EXPIRATION_KEY, expires.toISOString());
  };

  const handleSeClick = () => {
    if (!isOnlyReflexive) {
      setIsSeManuallyActive((prev) => !prev);
    }
  };

  const handleCanonicalClick = () => {
    setCanonicalType((prev) =>
      prev === "canonical1" ? "canonical2" : "canonical1",
    );

    setIsSeManuallyActive(false);
  };

  return (
    <section>
      <div>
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
      </div>

      <div className={styles.table_tabs}>
        <div className={styles.table_tabs_pronouns_container}>
          {["ela", "elu", "ele"].map((pronoun) => (
            <button
              key={pronoun}
              className={`${styles.table_tabs_pronouns_button} ${
                activePronoun === pronoun ? styles.active : styles.inactive
              }`}
              onClick={() => handlePronounClick(pronoun)}
            >
              {pronoun}
            </button>
          ))}
        </div>

        <div className={styles.table_tabs_se_container}>
          <button
            className={`${styles.table_tabs_se_button} ${
              isSeActive ? styles.active : styles.inactive
            }`}
            onClick={handleSeClick}
          >
            -se
          </button>
        </div>
      </div>

      {isMultiple && (
        <div className={styles.table_tabs_mult_container}>
          <button
            className={`${styles.table_tabs_mult_button} ${
              canonicalType === "canonical1" ? styles.active : styles.inactive
            }`}
            onClick={handleCanonicalClick}
          >
            conj 1
          </button>

          <button
            className={`${styles.table_tabs_mult_button} ${
              canonicalType === "canonical2" ? styles.active : styles.inactive
            }`}
            onClick={handleCanonicalClick}
          >
            conj 2
          </button>
        </div>
      )}

      <div className={styles.table}>
        {/* Indicativo */}
        <div className={styles.b1}>
          <h3 className={styles.mod}>Indicativo</h3>

          <div className={styles.row}>
            <Block
              adv=""
              ten="Presente"
              canonical={conjugations}
              mod="pr_ind"
              modext="Indicativo"
              activePronoun={activePronoun}
              isSeActive={isSeActive}
            />

            <Block
              adv=""
              ten="Pretérito Perfeito"
              canonical={conjugations}
              mod="pt1_ind"
              modext="Indicativo"
              activePronoun={activePronoun}
              isSeActive={isSeActive}
            />

            <Block
              adv=""
              ten="Pretérito Imperfeito"
              canonical={conjugations}
              mod="pt2_ind"
              modext="Indicativo"
              activePronoun={activePronoun}
              isSeActive={isSeActive}
            />
          </div>

          <div className={styles.row}>
            <Block
              adv=""
              ten="Pretérito Mais-que-perfeito"
              canonical={conjugations}
              mod="pt3_ind"
              modext="Indicativo"
              activePronoun={activePronoun}
              isSeActive={isSeActive}
            />

            <Block
              adv=""
              ten="Futuro do Presente"
              canonical={conjugations}
              mod="ft1_ind"
              modext="Indicativo"
              activePronoun={activePronoun}
              isSeActive={isSeActive}
            />

            <Block
              adv=""
              ten="Futuro do Pretérito"
              canonical={conjugations}
              mod="ft2_ind"
              modext="Indicativo"
              activePronoun={activePronoun}
              isSeActive={isSeActive}
            />
          </div>
        </div>

        {/* Subjuntivo */}
        <div className={styles.b2}>
          <h3 className={styles.mod}>Subjuntivo</h3>

          <div className={styles.row}>
            <Block
              adv="que"
              ten="Presente"
              canonical={conjugations}
              mod="pr_sub"
              modext="Subjuntivo"
              activePronoun={activePronoun}
              isSeActive={isSeActive}
            />

            <Block
              adv="se"
              ten="Pretérito Imperfeito"
              canonical={conjugations}
              mod="pt_sub"
              modext="Subjuntivo"
              activePronoun={activePronoun}
              isSeActive={isSeActive}
            />

            <Block
              adv="quando"
              ten="Futuro"
              canonical={conjugations}
              mod="fut_sub"
              modext="Subjuntivo"
              activePronoun={activePronoun}
              isSeActive={isSeActive}
            />
          </div>
        </div>

        {/* Imperativo */}
        <div className={styles.b3}>
          <section className={styles.section1_b3}>
            <h3 className={styles.mod}>Imperativo</h3>

            <div className={styles.row}>
              <Block
                adv=""
                ten="Afirmativo"
                canonical={conjugations}
                mod="im1"
                modext="Imperativo"
                activePronoun={activePronoun}
                isSeActive={isSeActive}
              />

              <Block
                adv="não"
                ten="Negativo"
                canonical={conjugations}
                mod="im2"
                modext="Imperativo"
                activePronoun={activePronoun}
                isSeActive={isSeActive}
              />
            </div>
          </section>

          <section className={styles.section2_b3}>
            {/* Infinitivo */}
            <h3 className={styles.mod}>Infinitivo</h3>

            <div className={styles.row}>
              <Block
                adv="por"
                ten="Pessoal"
                canonical={conjugations}
                mod="inf"
                modext="Infinitivo"
                activePronoun={activePronoun}
                isSeActive={isSeActive}
              />
            </div>
          </section>
        </div>
      </div>
    </section>
  );
}
