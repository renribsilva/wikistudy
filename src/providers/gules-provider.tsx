"use client";

import {
  createContext,
  use,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { getOfflineData, resolveVerb } from "gules";

type GulesData = Awaited<ReturnType<typeof getOfflineData>>;

type GulesResult = Awaited<ReturnType<typeof resolveVerb>>;

type GulesContextType = {
  data: GulesData | null;
  loading: boolean;
  error: Error | null;
  result: GulesResult | null;
  setResult: (result: GulesResult | null) => void;
};

const GulesContext = createContext<GulesContextType | null>(null);

type GulesProviderProps = {
  children: ReactNode;
};

export function GulesProvider({ children }: GulesProviderProps) {
  const [data, setData] = useState<GulesData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [result, setResult] = useState<GulesResult | null>(null);

  const loadPromiseRef = useRef<Promise<GulesData> | null>(null);

  useEffect(() => {
    let active = true;

    loadPromiseRef.current ??= getOfflineData();

    loadPromiseRef.current
      .then((result) => {
        if (active) {
          setData(result);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setError(
            err instanceof Error
              ? err
              : new Error("Erro ao carregar os dados do Gules."),
          );
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const value = useMemo(
    () => ({ data, loading, error, result, setResult }),
    [data, loading, error, result],
  );

  return <GulesContext value={value}>{children}</GulesContext>;
}

export function useGules() {
  const context = use(GulesContext);

  if (!context) {
    throw new Error("useGules deve ser utilizado dentro de GulesProvider.");
  }

  return context;
}
