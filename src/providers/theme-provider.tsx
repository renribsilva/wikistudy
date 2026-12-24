"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import { OPTIONAL_THEMES } from "@/app/lib/themes/themes-config";

interface ThemeProviderProps {
  children: React.ReactNode;
}

export function ThemeProvider({ children }: ThemeProviderProps) {
  const scriptProps =
    typeof window === "undefined"
      ? undefined
      : { type: "application/json" as const };

  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      themes={["system", "light", "dark", ...OPTIONAL_THEMES]}
      disableTransitionOnChange
      scriptProps={scriptProps}
    >
      {children}
    </NextThemesProvider>
  );
}
