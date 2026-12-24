"use client";

import { useCallback } from "react";
import { useTheme } from "next-themes";

import { updateUserTheme } from "@/app/lib/settings/update-theme";
import type { DefaultTheme } from "@/app/lib/themes/themes-config";

/**
 * Aplica um tema padrão e o salva na conta, se houver usuário logado.
 * Retorna false quando nada foi salvo no banco.
 */
export function useSelectDefaultTheme() {
  const { setTheme } = useTheme();

  return useCallback(
    async (theme: DefaultTheme) => {
      setTheme(theme);

      try {
        return (await updateUserTheme(theme)).ok;
      } catch {
        return false;
      }
    },
    [setTheme],
  );
}
