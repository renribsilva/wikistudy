import { GulesProvider } from "@/providers/gules-provider";
import type { ReactNode } from "react";

type GulesLayoutProps = {
  children: ReactNode;
};

export default function GulesLayout({ children }: GulesLayoutProps) {
  return <GulesProvider>{children}</GulesProvider>;
}
