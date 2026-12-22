import type { ReactNode } from "react";
import { getOptionalGulesPreferences } from "@/app/lib/authorization/dal";
import { GulesProvider } from "@/providers/gules-provider";
import styles from "./gules.module.css";
import GulesLayoutNavigation from "@/components/tsx/routes/dashboard/tools/gules/gules-navigation";

type GulesLayoutProps = {
  children: ReactNode;
};

export default async function GulesLayout({ children }: GulesLayoutProps) {
  const preferences = await getOptionalGulesPreferences();

  return (
    <GulesProvider
      initialPronoun={preferences?.pronoun ?? "ela"}
      isAuthenticated={preferences !== null}
    >
      <div className={styles.layout_container}>
        <GulesLayoutNavigation />

        <section className={styles.layout_content}>{children}</section>
      </div>
    </GulesProvider>
  );
}
