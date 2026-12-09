import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/app/lib/database/db";
import { getUser } from "@/app/lib/authorization/dal";
import { updateUserTheme } from "@/app/lib/settings/update-theme";
import {
  saveCustomTheme,
  setCustomThemeActive,
} from "@/app/lib/settings/update-custom-theme";
import { ThemeSelectorCard } from "@/components/tsx/routes/appearance/theme-selector";
import styles from "./appearance.module.css";
import { OPTIONAL_THEMES, OptionalTheme } from "@/app/lib/themes/themes-config";
import { userPreferences } from "@/app/lib/database/schema";

export const metadata: Metadata = {
  title: "Aparência | WikiStudy",
  description: "Gerencie o tema opcional da sua conta no WikiStudy.",
};

function normalizeOptionalTheme(
  value: string | null | undefined,
): OptionalTheme | null {
  if (value && (OPTIONAL_THEMES as readonly string[]).includes(value)) {
    return value as OptionalTheme;
  }
  return null;
}

export default async function AccountAppearancePage() {
  const user = await getUser();

  if (!user) {
    redirect("/login");
  }

  const [pref] = await db
    .select({
      theme: userPreferences.theme,
      customThemeName: userPreferences.customThemeName,
      customThemeDescription: userPreferences.customThemeDescription,
      customThemeColors: userPreferences.customThemeColors,
      isCustomThemeActive: userPreferences.isCustomThemeActive,
    })
    .from(userPreferences)
    .where(eq(userPreferences.userId, user.id))
    .limit(1);

  const initialTheme: OptionalTheme | null = normalizeOptionalTheme(
    pref?.theme,
  );
  const isCustomActiveFromDb = Boolean(pref?.isCustomThemeActive);

  const initialCustomTheme = {
    name: pref?.customThemeName ?? "",
    description: pref?.customThemeDescription ?? "",
    colors: pref?.customThemeColors ?? {},
    isActive: isCustomActiveFromDb,
  };

  return (
    <main
      className={styles.appearance_container}
      aria-labelledby="account-appearance-title"
    >
      <header className={styles.appearance_header}>
        <div className={styles.appearance_ascoisas}>
          <h1 id="account-appearance-title" className={styles.appearance_title}>
            Aparência
          </h1>
          <p className={styles.appearance_subtitle}>
            Gerencie o tema opcional da sua conta. Os modos padrão (sistema,
            claro e escuro) continuam no seletor global.
          </p>
        </div>
      </header>
      <div className={styles.appearance_ascoisas}>
        <ThemeSelectorCard
          initialTheme={
            initialTheme && !isCustomActiveFromDb ? initialTheme : null
          }
          onSave={updateUserTheme}
          initialCustomTheme={initialCustomTheme}
          onSaveCustomTheme={saveCustomTheme}
          onToggleCustomActive={setCustomThemeActive}
        />
      </div>
    </main>
  );
}
