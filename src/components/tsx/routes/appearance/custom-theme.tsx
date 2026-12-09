"use client";

import { SyntheticEvent, useState } from "react";
import styles from "./appearance.module.css";
import {
  OPTIONAL_THEMES,
  THEME_CONFIG,
  ThemeConfig,
  type OptionalTheme,
} from "@/app/lib/themes/themes-config";
import PrimaryButton from "../../buttons/primary/primary-button";
import ButtonSpinner from "../../snacks/button-spiner";
import { StatusBadge } from "../../snacks/status-badge";
import PrimaryInput from "../../buttons/primary/primary-input";

export interface CustomThemeDraft {
  name: string;
  description: string;
  colors: Record<string, string>;
}

const MEUTEMA_VAR_BY_INDEX = [
  "--color-bg-primary-meutema",
  "--color-bg-secondary-meutema",
  "--color-txt-primary-meutema",
  "--color-txt-secondary-meutema",
  "--color-border-button-meutema",
  "--color-accent-meutema",
] as const;

const DEFAULT_FALLBACK_HEX = [
  "#f7f7f7", // --color-bg-primary-light
  "#ffffff", // --color-bg-secondary-light
  "#19191a", // --color-txt-primary-light (hsl(240, 2%, 10%))
  "#68686d", // --color-txt-secondary-light (hsl(240, 3%, 42%))
  "#e1e1e1", // --color-border-button-light (#e1e1e1ab)
  "#3284eb", // --color-accent-light
] as const;

const BASE_THEME_KEY: OptionalTheme = OPTIONAL_THEMES[0] ?? "tokyonight";
const BASE_SWATCHES: readonly ThemeConfig["colors"][number][] =
  THEME_CONFIG[BASE_THEME_KEY].colors;

function normalizeToHex(value: string | undefined, fallback: string): string {
  if (!value) return fallback;
  const trimmed = value.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-f]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return fallback;
}

interface CustomThemeFormProps {
  initialDraft?: Partial<CustomThemeDraft>;
  isActive?: boolean;
  isBusy?: boolean;
  activeAction?: "save" | "toggle" | null;
  onToggleActive?: (colors: Record<string, string>) => Promise<void> | void;
  onSave?: (draft: CustomThemeDraft) => Promise<void> | void;
}

export function CustomThemeForm({
  initialDraft,
  isActive = false,
  isBusy = false,
  activeAction = null,
  onToggleActive,
  onSave,
}: CustomThemeFormProps) {
  const [name, setName] = useState(initialDraft?.name ?? "");
  const [description, setDescription] = useState(
    initialDraft?.description ?? "",
  );
  const [colors, setColors] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    BASE_SWATCHES.forEach((swatch, index) => {
      const fallback = DEFAULT_FALLBACK_HEX[index] ?? "#9ca3af";
      const meuTemaVar = MEUTEMA_VAR_BY_INDEX[index];
      const existing =
        (meuTemaVar ? initialDraft?.colors?.[meuTemaVar] : undefined) ??
        initialDraft?.colors?.[swatch.variable];
      const targetKey = meuTemaVar ?? swatch.variable;
      initial[targetKey] = normalizeToHex(existing, fallback);
    });
    return initial;
  });

  function applyMeuTemaColorToDom(index: number, hex: string) {
    if (typeof document === "undefined") return;
    const meuTemaVar = MEUTEMA_VAR_BY_INDEX[index];
    if (meuTemaVar) {
      document.documentElement.style.setProperty(meuTemaVar, hex);
    }
  }

  function handleColorInput(index: number, hexValue: string) {
    const normalized = normalizeToHex(hexValue, "#000000");
    const meuTemaVar = MEUTEMA_VAR_BY_INDEX[index];
    if (!meuTemaVar) return;

    setColors((prev) => ({
      ...prev,
      [meuTemaVar]: normalized,
    }));

    if (isActive) {
      applyMeuTemaColorToDom(index, normalized);
    }
  }

  async function handleSubmit(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!onSave || isBusy) return;

    await onSave({
      name: name.trim(),
      description: description.trim(),
      colors,
    });
  }

  async function handleToggleClick() {
    if (!onToggleActive || isBusy) return;
    await onToggleActive(colors);
  }

  return (
    <form
      onSubmit={handleSubmit}
      className={styles.theme_selector_card}
      aria-label="Meu tema"
    >
      <div className={styles.theme_selector_top}>
        <div className={styles.theme_selector_info}>
          <div className={styles.custom_theme_header_row}>
            <h2 className={styles.theme_selector_title}>
              {name.trim() ? name.trim() : "Meu tema"}
            </h2>
            {isActive && <StatusBadge text="Ativo" color="green" />}
          </div>
          <p className={styles.theme_selector_subtitle}>
            {description.trim()
              ? description.trim()
              : "Defina um nome, uma descrição e escolha as cores das variáveis da interface."}
          </p>
        </div>

        <div className={styles.custom_theme_actions}>
          {onToggleActive && (
            <PrimaryButton
              type="button"
              disabled={isBusy}
              aria-pressed={isActive}
              onClick={handleToggleClick}
            >
              {activeAction === "toggle" ? (
                <>
                  <ButtonSpinner />
                  <span>Aguarde...</span>
                </>
              ) : (
                <span>{isActive ? "Desativar" : "Ativar"}</span>
              )}
            </PrimaryButton>
          )}

          {onSave && (
            <PrimaryButton type="submit" disabled={isBusy}>
              {activeAction === "save" ? (
                <>
                  <ButtonSpinner />
                  <span>Aguarde...</span>
                </>
              ) : (
                <span>Salvar</span>
              )}
            </PrimaryButton>
          )}
        </div>
      </div>

      <div className={styles.custom_theme_fields}>
        <label className={styles.custom_theme_field}>
          <span className={styles.theme_selector_swatch_name}>Nome</span>
          <PrimaryInput
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Meu tema escuro"
            maxLength={40}
            disabled={isBusy}
            required
          />
        </label>

        <label className={styles.custom_theme_field}>
          <span className={styles.theme_selector_swatch_name}>Descrição</span>
          <PrimaryInput
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Descreva brevemente esse tema..."
            maxLength={140}
            disabled={isBusy}
          />
        </label>
      </div>

      <div
        className={styles.theme_selector_swatches}
        aria-label="Seletor de cores do tema"
      >
        {BASE_SWATCHES.map((swatch, index) => {
          const meuTemaVar = MEUTEMA_VAR_BY_INDEX[index];
          const fallback = DEFAULT_FALLBACK_HEX[index] ?? "#9ca3af";
          const currentHex =
            (meuTemaVar ? colors[meuTemaVar] : undefined) ??
            colors[swatch.variable] ??
            fallback;

          return (
            <label
              key={meuTemaVar ?? swatch.variable}
              className={styles.theme_selector_swatch}
              title={`${swatch.name}: ${currentHex}`}
              style={{ cursor: "pointer" }}
            >
              <input
                type="color"
                className={styles.custom_theme_color_input}
                value={currentHex}
                disabled={isBusy}
                onChange={(e) => handleColorInput(index, e.target.value)}
                aria-label={`Selecionar cor para ${swatch.name}`}
              />
              <span className={styles.theme_selector_swatch_meta}>
                <span className={styles.theme_selector_swatch_name}>
                  {swatch.name}
                </span>
                <span className={styles.theme_selector_swatch_code}>
                  {currentHex}
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </form>
  );
}
