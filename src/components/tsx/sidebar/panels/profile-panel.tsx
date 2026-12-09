"use client";

import Link from "next/link";
import styles from "./panels.module.css";
import { logout } from "@/app/lib/session/actions";
import Logout from "@/components/svg/sidebar/logout";
import Home from "@/components/svg/home";
import Palette from "@/components/svg/sidebar/palette";
import Code from "@/components/svg/sidebar/code";
import Settings from "@/components/svg/sidebar/settings";
import Theme from "../../buttons/theme-button";
import { useSidebarNav } from "@/providers/sidebar-provider";

interface ProfilePanelProps {
  userEmail?: string | null;
  userRole?: string | null;
  onNavigate: () => void;
}

export default function ProfilePanel({
  userRole,
  onNavigate,
}: ProfilePanelProps) {
  const canBecomeCollaborator =
    userRole != null && userRole !== "colab" && userRole !== "admin";
  const { reset } = useSidebarNav();

  return (
    <div className={styles.profile_list}>
      <div>
        <Link
          href="/dashboard"
          className={styles.profile_list_button}
          onClick={onNavigate}
        >
          <div className={styles.profile_list_icon}>
            <Home width="21px" height="21px" />
          </div>
          <div>Home</div>
        </Link>

        <Link
          href="/dashboard/account/settings"
          className={styles.profile_list_button}
          onClick={onNavigate}
        >
          <div className={styles.profile_list_icon}>
            <Settings width="20px" height="20px" />
          </div>
          <div>Configurações</div>
        </Link>

        <Link
          href="/dashboard/account/appearance"
          className={styles.profile_list_button}
          onClick={onNavigate}
        >
          <div className={styles.profile_list_icon}>
            <Palette width="20px" height="20px" />
          </div>
          <div>Aparência</div>
        </Link>

        {canBecomeCollaborator && (
          <Link
            href="/dashboard/account/colab"
            className={styles.profile_list_button}
            onClick={onNavigate}
          >
            <div className={styles.profile_list_icon}>
              <Code width="20px" height="20px" />
            </div>
            <div>Seja um colaborador</div>
          </Link>
        )}
      </div>

      <div className={styles.profile_footer_group}>
        <hr className={styles.profile_divider} />
        <div
          className={`${styles.profile_list_button} ${styles.profile_theme_row}`}
        >
          <div>Tema</div>
          <Theme compact />
        </div>
        <form
          action={logout}
          onSubmit={() => reset()}
          className={styles.profile_logout_form}
        >
          <button type="submit" className={styles.profile_list_button}>
            <div>Sair</div>
            <div className={styles.profile_list_icon}>
              <Logout width="20px" height="20px" />
            </div>
          </button>
        </form>
      </div>
    </div>
  );
}
