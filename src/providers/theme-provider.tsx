"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import type { OptionalTheme } from "@/app/lib/themes/themes-config";
import { OPTIONAL_THEMES } from "@/app/lib/themes/themes-config";

interface ThemeProviderProps {
  children: React.ReactNode;
  initialTheme: OptionalTheme | null;
}

export function ThemeProvider({ children, initialTheme }: ThemeProviderProps) {
  const scriptProps =
    typeof window === "undefined"
      ? undefined
      : { type: "application/json" as const };

  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme={initialTheme ?? "system"}
      enableSystem
      themes={["system", "light", "dark", ...OPTIONAL_THEMES]}
      disableTransitionOnChange
      scriptProps={scriptProps}
    >
      {children}
    </NextThemesProvider>
  );
}
