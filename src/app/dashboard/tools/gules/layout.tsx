import Link from "next/link";
import type { ReactNode } from "react";
import { GulesProvider } from "@/providers/gules-provider";

type GulesLayoutProps = {
  children: ReactNode;
};

export default function GulesLayout({ children }: GulesLayoutProps) {
  return (
    <GulesProvider>
      <div>
        <nav aria-label="Navegação do Gules">
          <Link href="/dashboard/tools/gules">Conjugador</Link>
          <Link href="/dashboard/tools/gules/sobre">Sobre</Link>
          <Link href="/dashboard/tools/gules/estatisticas">Estatísticas</Link>
          <Link href="/dashboard/tools/gules/referencias">Referências</Link>
        </nav>

        {children}
      </div>
    </GulesProvider>
  );
}
