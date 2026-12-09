"use client";

import { createContext, use, useEffect, useRef } from "react";
import { useTheme } from "next-themes";
import { OptionalTheme } from "@/app/lib/themes/themes-config";

const MEUTEMA_VARS = [
  "--color-bg-primary-meutema",
  "--color-bg-secondary-meutema",
  "--color-txt-primary-meutema",
  "--color-txt-secondary-meutema",
  "--color-border-button-meutema",
  "--color-accent-meutema",
] as const;

export interface ContextPreferences {
  theme?: OptionalTheme | null;
  customThemeName?: string | null;
  customThemeDescription?: string | null;
  customThemeColors?: Record<string, string> | null;
  isCustomThemeActive?: boolean;
}

const PreferencesContext = createContext<{
  preferences: ContextPreferences | null;
}>({
  preferences: null,
});

function clearMeuTemaDom() {
  if (typeof document === "undefined") return;
  document.documentElement.classList.remove("meutema");
  for (const prop of MEUTEMA_VARS) {
    document.documentElement.style.removeProperty(prop);
  }
}

function applyMeuTemaDom(colors: Record<string, string>) {
  if (typeof document === "undefined") return;
  document.documentElement.classList.add("meutema");
  for (const prop of MEUTEMA_VARS) {
    const hex = colors[prop];
    if (hex && /^#[0-9a-fA-F]{6}$/.test(hex.trim())) {
      document.documentElement.style.setProperty(
        prop,
        hex.trim().toLowerCase(),
      );
    }
  }
}

export function PreferencesProvider({
  preferences,
  children,
}: {
  preferences: ContextPreferences | null;
  children: React.ReactNode;
}) {
  const { theme, setTheme } = useTheme();
  const initializedThemeRef = useRef(false);

  const serverTheme = preferences?.theme ?? null;
  const isCustomActive = Boolean(preferences?.isCustomThemeActive);
  const customColors = preferences?.customThemeColors ?? null;

  useEffect(() => {
    if (!preferences) {
      clearMeuTemaDom();
      initializedThemeRef.current = false;
      return;
    }

    if (isCustomActive && customColors) {
      applyMeuTemaDom(customColors);
      return;
    }

    clearMeuTemaDom();

    if (!initializedThemeRef.current && serverTheme) {
      initializedThemeRef.current = true;
      if (theme !== serverTheme) {
        setTheme(serverTheme);
      }
    }
  }, [preferences, isCustomActive, customColors, serverTheme, theme, setTheme]);

  return (
    <PreferencesContext value={{ preferences }}>{children}</PreferencesContext>
  );
}

export function usePreferences() {
  return use(PreferencesContext);
}
