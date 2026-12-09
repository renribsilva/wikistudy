"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import styles from "./appearance.module.css";
import {
  OPTIONAL_THEMES,
  OptionalTheme,
  THEME_CONFIG,
  ThemeConfig,
} from "@/app/lib/themes/themes-config";
import PrimaryButton from "../../buttons/primary/primary-button";
import ButtonSpinner from "../../snacks/button-spiner";
import { StatusBadge } from "../../snacks/status-badge";
import { CustomThemeDraft, CustomThemeForm } from "./custom-theme";

const MEUTEMA_VARS = [
  "--color-bg-primary-meutema",
  "--color-bg-secondary-meutema",
  "--color-txt-primary-meutema",
  "--color-txt-secondary-meutema",
  "--color-border-button-meutema",
  "--color-accent-meutema",
] as const;

interface SaveThemeResult {
  ok: boolean;
  error?: string;
  theme?: OptionalTheme | null;
}

export interface InitialCustomThemeProp {
  name?: string;
  description?: string;
  colors?: Record<string, string>;
  isActive?: boolean;
}

interface CustomThemeActionResult {
  ok: boolean;
  error?: string;
  isActive?: boolean;
}

interface ThemeSelectorCardProps {
  initialTheme: OptionalTheme | null;
  onSave: (theme: OptionalTheme | null) => Promise<SaveThemeResult>;
  initialCustomTheme?: InitialCustomThemeProp;
  onSaveCustomTheme?: (
    draft: CustomThemeDraft & { isActive?: boolean },
  ) => Promise<CustomThemeActionResult>;
  onToggleCustomActive?: (
    isActive: boolean,
  ) => Promise<CustomThemeActionResult>;
}

export function ThemeSelectorCard({
  initialTheme,
  onSave,
  initialCustomTheme,
  onSaveCustomTheme,
  onToggleCustomActive,
}: ThemeSelectorCardProps) {
  const { setTheme } = useTheme();
  const [confirmedTheme, setConfirmedTheme] = useState<OptionalTheme | null>(
    initialTheme,
  );
  const [savingTheme, setSavingTheme] = useState<OptionalTheme | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [computedByTheme, setComputedByTheme] = useState<
    Record<string, string[]>
  >({});

  const [isCustomActive, setIsCustomActive] = useState(
    Boolean(initialCustomTheme?.isActive),
  );
  const [customAction, setCustomAction] = useState<"save" | "toggle" | null>(
    null,
  );

  const [previousInitialTheme, setPreviousInitialTheme] =
    useState(initialTheme);

  if (initialTheme !== previousInitialTheme) {
    setPreviousInitialTheme(initialTheme);

    if (!savingTheme) {
      setConfirmedTheme(initialTheme);
    }
  }

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const rootStyles = getComputedStyle(document.documentElement);
      const nextMap: Record<string, string[]> = {};

      for (const themeKey of OPTIONAL_THEMES) {
        const cfg = THEME_CONFIG[themeKey];
        if (!cfg) continue;

        nextMap[themeKey] = cfg.colors.map(({ variable }) =>
          rootStyles.getPropertyValue(variable).trim(),
        );
      }

      setComputedByTheme(nextMap);
    });

    return () => cancelAnimationFrame(frame);
  }, [confirmedTheme]);

  function clearMeuTemaVarsFromDom() {
    if (typeof document === "undefined") return;
    document.documentElement.classList.remove("meutema");
    for (const v of MEUTEMA_VARS) {
      document.documentElement.style.removeProperty(v);
    }
  }

  function applyMeuTemaVarsToDom(colors: Record<string, string>) {
    if (typeof document === "undefined") return;
    const baseSwatches: readonly ThemeConfig["colors"][number][] =
      THEME_CONFIG[OPTIONAL_THEMES[0] ?? "tokyonight"].colors;

    document.documentElement.classList.add("meutema");

    baseSwatches.forEach((swatch, index) => {
      const meuTemaVar = MEUTEMA_VARS[index];
      if (!meuTemaVar) return;

      const hex = colors[meuTemaVar] ?? colors[swatch.variable];
      if (hex) {
        document.documentElement.style.setProperty(meuTemaVar, hex);
      }
    });
  }

  function applyTheme(themeValue: OptionalTheme | null) {
    if (typeof document !== "undefined") {
      OPTIONAL_THEMES.forEach((themeName) => {
        document.documentElement.classList.remove(themeName);
      });
      document.documentElement.removeAttribute("data-theme");
    }

    if (themeValue) {
      setTheme(themeValue);
      return;
    }

    setTheme("system");
  }

  async function handleToggle(item: OptionalTheme) {
    if (savingTheme || customAction) return;

    const targetTheme: OptionalTheme | null =
      confirmedTheme === item && !isCustomActive ? null : item;

    setSavingTheme(item);
    setMessage(null);
    setError(null);

    try {
      if (targetTheme && isCustomActive && onToggleCustomActive) {
        await onToggleCustomActive(false);
      }

      const res = await onSave(targetTheme);

      if (!res.ok) {
        applyTheme(confirmedTheme);
        setError(res.error ?? "Não foi possível atualizar o tema.");
        return;
      }

      const finalTheme = res.theme !== undefined ? res.theme : targetTheme;
      if (finalTheme) {
        clearMeuTemaVarsFromDom();
        setIsCustomActive(false);
      }
      setConfirmedTheme(finalTheme);
      applyTheme(finalTheme);
      setMessage(
        finalTheme
          ? `${THEME_CONFIG[finalTheme].label} ativado.`
          : "Tema do sistema aplicado.",
      );
    } catch {
      applyTheme(confirmedTheme);
      setError("Falha ao atualizar o tema.");
    } finally {
      setSavingTheme(null);
    }
  }

  async function handleSaveCustom(draft: CustomThemeDraft) {
    if (savingTheme || customAction) return;

    setCustomAction("save");
    setMessage(null);
    setError(null);

    try {
      if (onSaveCustomTheme) {
        const res = await onSaveCustomTheme({
          ...draft,
          isActive: isCustomActive,
        });
        if (!res.ok) {
          setError(
            res.error ?? "Não foi possível salvar o tema personalizado.",
          );
          return;
        }
      }

      if (isCustomActive) {
        applyMeuTemaVarsToDom(draft.colors);
      }

      setMessage(
        draft.name ? `Tema "${draft.name}" salvo.` : "Meu tema salvo.",
      );
    } catch {
      setError("Não foi possível salvar o tema personalizado.");
    } finally {
      setCustomAction(null);
    }
  }

  async function handleToggleCustom(colors: Record<string, string>) {
    if (savingTheme || customAction) return;

    setCustomAction("toggle");
    setMessage(null);
    setError(null);

    const nextActive = !isCustomActive;

    try {
      if (onToggleCustomActive) {
        const res = await onToggleCustomActive(nextActive);
        if (!res.ok) {
          setError(
            res.error ??
              "Não foi possível alterar o estado do tema personalizado.",
          );
          return;
        }
      }

      if (nextActive) {
        if (confirmedTheme) {
          await onSave(null);
          setConfirmedTheme(null);
          applyTheme(null);
        }
        applyMeuTemaVarsToDom(colors);
        setIsCustomActive(true);
        setMessage("Meu tema ativado.");
      } else {
        clearMeuTemaVarsFromDom();
        setIsCustomActive(false);
        applyTheme(confirmedTheme);
        setMessage("Meu tema desativado.");
      }
    } catch {
      setError("Não foi possível alterar o estado do tema personalizado.");
    } finally {
      setCustomAction(null);
    }
  }

  const isAnyBusy = Boolean(savingTheme) || Boolean(customAction);

  return (
    <div
      className={styles.theme_selector_list}
      role="group"
      aria-label="Temas opcionais"
    >
      {OPTIONAL_THEMES.map((item) => {
        const config = THEME_CONFIG[item];
        if (!config) return null;

        const isActive = confirmedTheme === item && !isCustomActive;
        const isThisSaving = savingTheme === item;
        const colors = computedByTheme[item] ?? [];

        return (
          <div key={item} className={styles.theme_selector_card}>
            <div className={styles.theme_selector_top}>
              <div className={styles.theme_selector_info}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.5rem",
                    flexWrap: "wrap",
                  }}
                >
                  <h2 className={styles.theme_selector_title}>
                    {config.label}
                  </h2>
                  {isActive && <StatusBadge text="Ativo" color="green" />}
                </div>
                <p className={styles.theme_selector_subtitle}>
                  {config.description}
                </p>
              </div>
              <PrimaryButton
                type="button"
                disabled={isAnyBusy}
                aria-pressed={isActive}
                onClick={() => handleToggle(item)}
              >
                {isThisSaving ? (
                  <>
                    <ButtonSpinner />
                    <span>Aguarde...</span>
                  </>
                ) : (
                  <span>{isActive ? "Desativar" : "Ativar"}</span>
                )}
              </PrimaryButton>
            </div>
            <div
              className={styles.theme_selector_swatches}
              aria-label={`Paleta ${config.label}`}
            >
              {config.colors.map(
                (swatch: { name: string; variable: string }, index: number) => {
                  const hex = colors[index] || swatch.variable;

                  return (
                    <div
                      key={swatch.variable}
                      className={styles.theme_selector_swatch}
                      title={`${swatch.name}: ${hex}`}
                    >
                      <span
                        className={styles.theme_selector_swatch_square}
                        style={{ backgroundColor: `var(${swatch.variable})` }}
                      />
                      <span className={styles.theme_selector_swatch_meta}>
                        <span className={styles.theme_selector_swatch_name}>
                          {swatch.name}
                        </span>
                        <span className={styles.theme_selector_swatch_code}>
                          {hex}
                        </span>
                      </span>
                    </div>
                  );
                },
              )}{" "}
            </div>
          </div>
        );
      })}

      <CustomThemeForm
        initialDraft={initialCustomTheme}
        isActive={isCustomActive}
        isBusy={isAnyBusy}
        activeAction={customAction}
        onToggleActive={handleToggleCustom}
        onSave={handleSaveCustom}
      />

      {(savingTheme || customAction) && (
        <p className={styles.theme_selector_status} role="status">
          Aplicando alteração...
        </p>
      )}
      {!savingTheme && !customAction && message && (
        <p className={styles.theme_selector_status} role="status">
          {message}
        </p>
      )}
      {!savingTheme && !customAction && error && (
        <p className={styles.theme_selector_error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
