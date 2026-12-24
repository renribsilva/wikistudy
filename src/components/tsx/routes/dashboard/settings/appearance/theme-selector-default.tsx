"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import clsx from "clsx";

import styles from "./appearance.module.css";

import System from "@/components/svg/theme/system";
import Light from "@/components/svg/theme/light";
import Dark from "@/components/svg/theme/dark";

const DEFAULT_THEMES = [
  {
    value: "system",
    label: "Sistema",
    description: "Acompanhar dispositivo",
    Icon: System,
  },
  {
    value: "light",
    label: "Claro",
    description: "Aparência clara",
    Icon: Light,
  },
  {
    value: "dark",
    label: "Escuro",
    description: "Aparência escura",
    Icon: Dark,
  },
] as const;

interface ThemeSelectorDefaultProps {
  disabled: boolean;
  onSelect: (theme: (typeof DEFAULT_THEMES)[number]["value"]) => void;
}

function ThemeSelectorDefault({
  disabled,
  onSelect,
}: ThemeSelectorDefaultProps) {
  const { theme } = useTheme();

  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  if (!mounted) return null;

  const currentTheme = theme ?? "system";

  return (
    <section
      className={styles.theme_default_section}
      aria-label="Aparências padrão"
    >
      <div className={styles.theme_default_heading}>
        <div>
          <h2 className={styles.theme_default_title}>Aparência padrão</h2>

          <p className={styles.theme_default_description}>
            Escolha como o WikiStudy deve adaptar sua aparência.
          </p>
        </div>
      </div>

      <div className={styles.theme_default_grid} role="group">
        {DEFAULT_THEMES.map(({ value, label, description, Icon }) => {
          const isActive = currentTheme === value;

          return (
            <button
              key={value}
              type="button"
              className={clsx(
                styles.theme_default_card,
                isActive && styles.theme_default_card_active,
              )}
              disabled={disabled}
              onClick={() => onSelect(value)}
              aria-label={`Ativar tema ${label.toLowerCase()}`}
              aria-pressed={isActive}
            >
              <div
                className={clsx(
                  styles.theme_default_preview,
                  styles[`theme_default_preview_${value}`],
                )}
              >
                <div className={styles.theme_default_preview_window}>
                  <div className={styles.theme_default_preview_header}>
                    <span />
                    <span />
                    <span />
                  </div>

                  <div className={styles.theme_default_preview_content}>
                    <span />
                    <span />
                    <span />
                  </div>
                </div>
              </div>

              <div className={styles.theme_default_card_info}>
                <div className={styles.theme_default_card_heading}>
                  <Icon width="18px" height="18px" />

                  <span>{label}</span>
                </div>

                <span className={styles.theme_default_card_description}>
                  {description}
                </span>
              </div>

              {isActive && (
                <span className={styles.theme_default_active_indicator}>
                  Em uso
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}

export default ThemeSelectorDefault;
