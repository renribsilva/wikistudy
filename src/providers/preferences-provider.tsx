"use client";

import { createContext, use, useEffect, useRef } from "react";
import { useTheme } from "next-themes";
import { OptionalTheme } from "@/app/lib/themes/themes-config";

export interface ContextPreferences {
  theme?: OptionalTheme | null;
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
    if (initializedRef.current) return;

    const serverTheme = preferences?.theme;
    if (!serverTheme) return;

    initializedRef.current = true;
    if (theme !== serverTheme) {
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
