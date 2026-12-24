"use client";

import { createContext, use, useEffect, useRef } from "react";
import { useTheme } from "next-themes";
import { SavedTheme } from "@/app/lib/themes/themes-config";

export interface ContextPreferences {
  theme?: SavedTheme | null;
}

const PreferencesContext = createContext<{
  preferences: ContextPreferences | null;
}>({
  preferences: null,
});

export function PreferencesProvider({
  preferences,
  children,
}: {
  preferences: ContextPreferences | null;
  children: React.ReactNode;
}) {
  const { theme, setTheme } = useTheme();
  const initializedRef = useRef(false);

  useEffect(() => {
    // Só na montagem: depois disso, vale a escolha feita na tela.
    if (initializedRef.current) return;
    initializedRef.current = true;

    const serverTheme = preferences?.theme;
    if (serverTheme && theme !== serverTheme) {
      setTheme(serverTheme);
    }
  }, [preferences?.theme, theme, setTheme]);

  return (
    <PreferencesContext value={{ preferences }}>{children}</PreferencesContext>
  );
}

export function usePreferences() {
  return use(PreferencesContext);
}
