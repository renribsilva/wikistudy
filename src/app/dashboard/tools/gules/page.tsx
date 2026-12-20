"use client";

import GulesTable from "@/components/tsx/routes/dashboard/tools/gules-table";
import { useGulesReactFlow } from "@/hooks/use-gules-react-flow";
import { useGules } from "@/providers/gules-provider";

export function GulesPage() {
  const { data, loading, error } = useGules();
  const { state } = useGulesReactFlow();

  if (loading) return <p>Carregando dados...</p>;
  if (error) return <p>Erro ao carregar: {error.message}</p>;
  if (!data) return null;
  console.log(data);
  return (
    <section>
      <GulesTable
        conj={state.conjugations}
        canonical={
          state.canonical === "canonical2" ? "canonical2" : "canonical1"
        }
      />
    </section>
  );
}
