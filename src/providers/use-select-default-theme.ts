"use client";

import { useCallback } from "react";
import { useTheme } from "next-themes";

import { clearUserTheme } from "@/app/lib/settings/clear-theme";

/** Aplica um tema padrão e persiste a escolha. Retorna false se não salvar. */
export function useSelectDefaultTheme() {
  const { setTheme } = useTheme();

  return useCallback(
    async (theme: "system" | "light" | "dark") => {
      setTheme(theme);

      try {
        await clearUserTheme();
        return true;
      } catch {
        return false;
      }
    },
    [setTheme],
  );
}
