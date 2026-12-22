"use client";

import {
  createContext,
  Dispatch,
  SetStateAction,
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

export type GulesPronoun = "ela" | "elu" | "ele";

type GulesContextType = {
  data: GulesData | null;
  loading: boolean;
  error: Error | null;
  result: GulesResult | null;
  setResult: (result: GulesResult | null) => void;
  activePronoun: GulesPronoun;
  setActivePronoun: (pronoun: GulesPronoun) => void;
  isSeManuallyActive: boolean;
  setIsSeManuallyActive: Dispatch<SetStateAction<boolean>>;
  canonical: string;
  setCanonical: Dispatch<SetStateAction<string>>;
  isAuthenticated: boolean;
};

const GulesContext = createContext<GulesContextType | null>(null);

type GulesProviderProps = {
  children: ReactNode;
  initialPronoun?: GulesPronoun;
  isAuthenticated?: boolean;
};

type CanonicalType = "canonical1" | "canonical2";

export function GulesProvider({
  children,
  initialPronoun = "ela",
  isAuthenticated = false,
}: GulesProviderProps) {
  const [data, setData] = useState<GulesData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [result, setResult] = useState<GulesResult | null>(null);
  const [activePronoun, setActivePronoun] =
    useState<GulesPronoun>(initialPronoun);
  const [isSeManuallyActive, setIsSeManuallyActive] = useState(false);
  const [canonical, setCanonical] = useState<CanonicalType>("canonical1");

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
    () => ({
      data,
      loading,
      error,
      result,
      setResult,
      activePronoun,
      setActivePronoun,
      isSeManuallyActive,
      setIsSeManuallyActive,
      canonical,
      setCanonical,
      isAuthenticated,
    }),
    [
      data,
      loading,
      error,
      result,
      activePronoun,
      isSeManuallyActive,
      canonical,
      isAuthenticated,
    ],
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
