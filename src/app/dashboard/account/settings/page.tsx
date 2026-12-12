import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getUser } from "@/app/lib/authorization/dal";
import { deleteAccount } from "@/app/lib/settings/delete-account";
import { updateAvatarFace } from "@/app/lib/settings/update-avatar";
import { updateUserName } from "@/app/lib/settings/update-name";
import { updatePassword } from "@/app/lib/settings/update-password";
import styles from "./settings.module.css";
import { NameFormCard } from "@/components/tsx/routes/settings/name-form";
import { PasswordFormCard } from "@/components/tsx/routes/settings/password-form";
import { AccessLevelCard } from "@/components/tsx/routes/settings/acess-level";
import { FaceSelectorCard } from "@/components/tsx/routes/settings/face-selector";
import { DeleteAccountCard } from "@/components/tsx/routes/settings/delete-account";

export const metadata: Metadata = {
  title: "Configurações da conta | WikiStudy",
  description:
    "Gerencie a aparência do seu avatar e preferências da conta no WikiStudy.",
};

const DEFAULT_AVATAR_FACE = 1 as const;

export default async function AccountSettingsPage() {
  const user = await getUser();

  if (!user) {
    redirect("/login");
  }

  const initialFace = user.avatarFace ?? DEFAULT_AVATAR_FACE;

  return (
    <main
      className={styles.settings_container}
      aria-labelledby="account-settings-title"
    >
      <header>
        <div>
          <h1 id="account-settings-title" className={styles.settings_title}>
            Configurações da conta
          </h1>
          <p className={styles.settings_subtitle}>
            Gerencie as preferências visuais da sua conta.
          </p>
        </div>
      </header>
      <section
        className={styles.settings_section}
        aria-label="Personalização do perfil"
      >
        <NameFormCard initialName={user.name} onSave={updateUserName} />
        <PasswordFormCard
          hasPassword={user.hasPassword}
          emailVerified={user.emailVerified}
          onSave={updatePassword}
        />
        <AccessLevelCard role={user.role} />
        <FaceSelectorCard
          initialFace={initialFace}
          defaultFace={DEFAULT_AVATAR_FACE}
          onSave={updateAvatarFace}
        />
        <DeleteAccountCard
          hasPassword={user.hasPassword}
          onDelete={deleteAccount}
        />
      </section>
    </main>
  );
}
