"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import {
  DEFAULT_THEME_VALUES,
  OPTIONAL_THEMES,
  SAVED_THEMES,
  SavedTheme,
} from "@/app/lib/themes/themes-config";

interface ThemeProviderProps {
  children: React.ReactNode;
  initialTheme?: SavedTheme | null;
}

/*
 * Nas páginas públicas, um tema personalizado salvo no navegador é exibido
 * como claro. As chaves `remove-*` fazem o next-themes retirar a classe
 * personalizada deixada no <html> ao sair do dashboard.
 */
const PUBLIC_CLASSES: Record<string, string> = {
  light: "light",
  dark: "dark",
  ...Object.fromEntries(
    OPTIONAL_THEMES.flatMap((theme) => [
      [theme, "light"],
      [`remove-${theme}`, theme],
    ]),
  ),
};

function getScriptProps() {
  return typeof window === "undefined"
    ? undefined
    : { type: "application/json" as const };
}

/** Temas padrão e personalizados. */
export function ThemeProvider({ children, initialTheme }: ThemeProviderProps) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme={initialTheme ?? "system"}
      enableSystem
      themes={[...SAVED_THEMES]}
      disableTransitionOnChange
      scriptProps={getScriptProps()}
    >
      {children}
    </NextThemesProvider>
  );
}

/** Somente temas padrão, com o claro quando não há escolha salva. */
export function PublicThemeProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      themes={[...DEFAULT_THEME_VALUES]}
      value={PUBLIC_CLASSES}
      disableTransitionOnChange
      scriptProps={getScriptProps()}
    >
      {children}
    </NextThemesProvider>
  );
}
