import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getUser } from "@/app/lib/authorization/dal";
import { deleteAccount } from "@/app/lib/settings/delete-account";
import { updateAvatarFace } from "@/app/lib/settings/update-avatar";
import { updateUserName } from "@/app/lib/settings/update-name";
import { updatePassword } from "@/app/lib/settings/update-password";
import styles from "./account.module.css";
import { NameFormCard } from "@/components/tsx/routes/dashboard/settings/account/name-form";
import { PasswordFormCard } from "@/components/tsx/routes/dashboard/settings/account/password-form";
import { FaceSelectorCard } from "@/components/tsx/routes/dashboard/settings/account/face-selector";
import { DeleteAccountCard } from "@/components/tsx/routes/dashboard/settings/account/delete-account";

export const metadata: Metadata = {
  title: "Conta | WikiStudy",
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
    <div className={styles.account_container}>
      <header className={styles.account_header}>
        <h1 id="account-settings-title" className={styles.account_h1}>
          Conta WikiStudy
        </h1>
        <p className={styles.account_p}>
          Gerencie as preferências da sua conta.
        </p>
      </header>
      <section className={styles.account_section}>
        <NameFormCard initialName={user.name} onSave={updateUserName} />
        <PasswordFormCard
          hasPassword={user.hasPassword}
          onSave={updatePassword}
        />
        <FaceSelectorCard
          initialFace={initialFace}
          defaultFace={DEFAULT_AVATAR_FACE}
          onSave={updateAvatarFace}
        />
        <DeleteAccountCard
          hasPassword={user.hasPassword}
          isEditor={user.role === "colab" || user.role === "admin"}
          onDelete={deleteAccount}
        />
      </section>
    </div>
  );
}
