"use client";

import { useState } from "react";
import { resolveVerb } from "gules";
import { useGules } from "@/providers/gules-provider";
import { logGulesException } from "@/app/lib/gules/log-exception";

export const useGulesReactFlow = () => {
  const { data, result, setResult } = useGules();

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

      setError(exception);

      try {
        await logGulesException({
          errorName: exception.name,
          message: exception.message,
          stack: exception.stack ?? null,
          source: "resolveVerb",
          input: inputValue,
        });
      } catch {
        // A falha no registro não deve interferir no fluxo da interface.
      }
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
