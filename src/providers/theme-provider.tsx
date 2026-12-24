"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import { SAVED_THEMES, SavedTheme } from "@/app/lib/themes/themes-config";

interface ThemeProviderProps {
  children: React.ReactNode;
  initialTheme?: SavedTheme | null;
}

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
