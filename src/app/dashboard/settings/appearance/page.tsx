import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { updateUserTheme } from "@/app/lib/settings/update-theme";
import {
  getOptionalUserPreferences,
  getUser,
} from "@/app/lib/authorization/dal";

import { ThemeSelectorCard } from "@/components/tsx/routes/dashboard/settings/appearance/theme-selector";

import styles from "./appearance.module.css";

export const metadata: Metadata = {
  title: "Aparência | WikiStudy",
  description: "Gerencie o tema opcional da sua conta no WikiStudy.",
};

export default async function AccountAppearancePage() {
  const user = await getUser();

  if (!user) {
    redirect("/login");
  }

  const preferences = await getOptionalUserPreferences();
  const initialTheme = preferences?.theme ?? null;

  return (
    <div className={styles.appearance_container}>
      <header className={styles.appearance_header}>
        <h1 id="account-appearance-title" className={styles.appearance_h1}>
          Aparência
        </h1>
        <p className={styles.appearance_p}>
          Personalize a identidade visual do WikiStudy com temas e combinações
          de cores.
        </p>
      </header>
      <section className={styles.appearance_section}>
        <ThemeSelectorCard
          initialTheme={initialTheme}
          onSave={updateUserTheme}
        />
      </section>
    </div>
  );
}
