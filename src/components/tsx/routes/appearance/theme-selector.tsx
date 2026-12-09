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

interface SaveThemeResult {
  ok: boolean;
  error?: string;
  theme?: OptionalTheme | null;
}

interface ThemeSelectorCardProps {
  initialTheme: OptionalTheme | null;
  onSave: (theme: OptionalTheme | null) => Promise<SaveThemeResult>;
}

interface ThemeColor {
  name: string;
  variable: string;
  value: string;
}

export function ThemeSelectorCard({
  initialTheme,
  onSave,
}: ThemeSelectorCardProps) {
  const { setTheme } = useTheme();

  const [confirmedTheme, setConfirmedTheme] = useState<OptionalTheme | null>(
    initialTheme,
  );

  const [savingTheme, setSavingTheme] = useState<OptionalTheme | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [computedByTheme, setComputedByTheme] = useState<
    Partial<Record<OptionalTheme, ThemeColor[]>>
  >({});

  const [previousInitialTheme, setPreviousInitialTheme] =
    useState(initialTheme);

  if (initialTheme !== previousInitialTheme) {
    setPreviousInitialTheme(initialTheme);

    if (!savingTheme) {
      setConfirmedTheme(initialTheme);
    }
  }

  useEffect(() => {
    let active = true;

    const loadThemeColors = () => {
      const rootStyles = getComputedStyle(document.documentElement);

      const colorsByTheme = Object.fromEntries(
        OPTIONAL_THEMES.map((theme) => [
          theme,
          THEME_CONFIG[theme].colors.map(
            (color: ThemeConfig["colors"][number]) => ({
              ...color,
              value:
                rootStyles.getPropertyValue(color.variable).trim() ||
                color.variable,
            }),
          ),
        ]),
      ) as Record<OptionalTheme, ThemeColor[]>;

      if (active) {
        setComputedByTheme(colorsByTheme);
      }
    };

    const frame = requestAnimationFrame(loadThemeColors);

    return () => {
      active = false;
      cancelAnimationFrame(frame);
    };
  }, []);

  function applyTheme(themeValue: OptionalTheme | null) {
    OPTIONAL_THEMES.forEach((themeName) => {
      document.documentElement.classList.remove(themeName);
    });

    document.documentElement.removeAttribute("data-theme");

    setTheme(themeValue ?? "system");
  }

  async function handleToggle(item: OptionalTheme) {
    if (savingTheme) return;

    const targetTheme: OptionalTheme | null =
      confirmedTheme === item ? null : item;

    setSavingTheme(item);
    setMessage(null);
    setError(null);

    try {
      const res = await onSave(targetTheme);

      if (!res.ok) {
        applyTheme(confirmedTheme);
        setError(res.error ?? "Não foi possível atualizar o tema.");
        return;
      }

      const finalTheme = res.theme !== undefined ? res.theme : targetTheme;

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

  return (
    <div
      className={styles.theme_selector_list}
      role="group"
      aria-label="Temas opcionais"
    >
      {OPTIONAL_THEMES.map((item) => {
        const config = THEME_CONFIG[item];

        if (!config) return null;

        const isActive = confirmedTheme === item;
        const isThisSaving = savingTheme === item;

        const colors = computedByTheme[item];

        if (!colors) return null;

        return (
          <article
            key={item}
            className={`${styles.theme_selector_item} ${
              isActive ? styles.theme_selector_item_active : ""
            }`}
          >
            <div className={styles.theme_selector_content}>
              <div className={styles.theme_selector_info}>
                <div className={styles.theme_selector_heading}>
                  <h2 className={styles.theme_selector_title}>
                    {config.label}
                  </h2>

                  {isActive && <StatusBadge text="Em uso" color="green" />}
                </div>

                <p className={styles.theme_selector_subtitle}>
                  {config.description}
                </p>

                <div className={styles.theme_selector_action}>
                  <PrimaryButton
                    type="button"
                    disabled={Boolean(savingTheme)}
                    aria-pressed={isActive}
                    onClick={() => handleToggle(item)}
                  >
                    {isThisSaving ? (
                      <>
                        <ButtonSpinner />
                        <span>Aplicando...</span>
                      </>
                    ) : (
                      <span>
                        {isActive ? "Desativar tema" : "Aplicar tema"}
                      </span>
                    )}
                  </PrimaryButton>
                </div>
              </div>

              <div className={styles.theme_preview}>
                <div
                  className={styles.theme_preview_surface}
                  style={{ backgroundColor: colors[0].value }}
                >
                  <div
                    className={styles.theme_preview_window}
                    style={{
                      backgroundColor: colors[1].value,
                      borderColor: colors[4].value,
                    }}
                  >
                    <div className={styles.theme_preview_header}>
                      <span
                        className={styles.theme_preview_dot}
                        style={{ backgroundColor: colors[5].value }}
                      />

                      <span
                        className={styles.theme_preview_line}
                        style={{ backgroundColor: colors[4].value }}
                      />
                    </div>

                    <div className={styles.theme_preview_content}>
                      <span
                        className={styles.theme_preview_title}
                        style={{ color: colors[2].value }}
                      >
                        WikiStudy
                      </span>

                      <span
                        className={styles.theme_preview_description}
                        style={{ color: colors[3].value }}
                      >
                        Conhecimento em construção.
                      </span>

                      <span
                        className={styles.theme_preview_link}
                        style={{ color: colors[6].value }}
                      >
                        Explorar conteúdo
                      </span>

                      <div className={styles.theme_preview_semantic}>
                        <span style={{ backgroundColor: colors[7].value }} />
                        <span style={{ backgroundColor: colors[8].value }} />
                        <span style={{ backgroundColor: colors[9].value }} />
                      </div>

                      <span
                        className={styles.theme_preview_accent}
                        style={{ backgroundColor: colors[5].value }}
                      />
                    </div>
                  </div>
                </div>

                <div className={styles.theme_preview_caption}>
                  <span>PALETA DO TEMA</span>
                  <span>10 CORES</span>
                </div>
              </div>
            </div>
          </article>
        );
      })}

      {savingTheme && (
        <p className={styles.theme_selector_status} role="status">
          Aplicando tema...
        </p>
      )}

      {!savingTheme && message && (
        <p className={styles.theme_selector_status} role="status">
          {message}
        </p>
      )}

      {!savingTheme && error && (
        <p className={styles.theme_selector_error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
