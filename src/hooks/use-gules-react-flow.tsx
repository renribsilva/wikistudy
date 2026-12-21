"use client";

import { useState } from "react";
import { resolveVerb } from "gules";
import { useGules } from "@/providers/gules-provider";

type GulesResult = Awaited<ReturnType<typeof resolveVerb>>;

export const useGulesReactFlow = () => {
  const { data } = useGules();
  const [result, setResult] = useState<GulesResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const processEnter = async (inputValue: string) => {
    if (!data || loading) return;

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const response = await resolveVerb(inputValue, data);
      setResult(response);
    } catch (err) {
      const exception = err instanceof Error ? err : new Error(String(err));

      console.error("Erro ao resolver verbo:", exception);
      setError(exception);
    } finally {
      setLoading(false);
    }
  };

  return {
    result,
    loading,
    error,
    processEnter,
  };
};
