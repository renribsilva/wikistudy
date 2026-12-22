"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./panels.module.css";
import { logout } from "@/app/lib/session/actions";
import Logout from "@/components/svg/sidebar/logout";
import Palette from "@/components/svg/sidebar/palette";
import Code from "@/components/svg/sidebar/code";
import Theme from "../../buttons/theme-button";
import { useSidebarNav } from "@/providers/sidebar-provider";
import Profile from "@/components/svg/sidebar/profile";
import DeployCode from "@/components/svg/sidebar/deploy-code";

interface ProfilePanelProps {
  userEmail?: string | null;
  userRole?: string | null;
  onNavigate: () => void;
}

export default function SettingsPanel({
  userRole,
  onNavigate,
}: ProfilePanelProps) {
  const pathname = usePathname();
  const canBecomeCollaborator =
    userRole != null && userRole !== "colab" && userRole !== "admin";
  const { reset } = useSidebarNav();

  const isActive = (href: string) => pathname === href;

  return (
    <div className={styles.settings_list}>
      <nav aria-label="Menu do perfil" className={styles.settings_list_items}>
        <Link
          href="/dashboard/settings/account"
          data-active={
            isActive("/dashboard/settings/account") ? "true" : undefined
          }
          aria-current={
            isActive("/dashboard/settings/account") ? "page" : undefined
          }
          className={styles.settings_list_button}
          onClick={onNavigate}
        >
          <div className={styles.settings_list_button_start}>
            <div className={styles.settings_list_icon}>
              <Profile width="20px" height="20px" />
            </div>
            <span className={styles.settings_list_label}>Conta</span>
          </div>
        </Link>
        <Link
          href="/dashboard/settings/mediawiki"
          data-active={
            isActive("/dashboard/settings/mediawiki") ? "true" : undefined
          }
          aria-current={
            isActive("/dashboard/settings/mediawiki") ? "page" : undefined
          }
          className={styles.settings_list_button}
          onClick={onNavigate}
        >
          <div className={styles.settings_list_button_start}>
            <div className={styles.settings_list_icon}>
              <DeployCode width="20px" height="20px" />
            </div>
            <span className={styles.settings_list_label}>MediaWiki</span>
          </div>
        </Link>
        <Link
          href="/dashboard/settings/appearance"
          data-active={
            isActive("/dashboard/settings/appearance") ? "true" : undefined
          }
          aria-current={
            isActive("/dashboard/settings/appearance") ? "page" : undefined
          }
          className={styles.settings_list_button}
          onClick={onNavigate}
        >
          <div className={styles.settings_list_button_start}>
            <div className={styles.settings_list_icon}>
              <Palette width="20px" height="20px" />
            </div>
            <span className={styles.settings_list_label}>Aparência</span>
          </div>
        </Link>

        {canBecomeCollaborator && (
          <Link
            href="/dashboard/settings/mediawiki"
            data-active={
              isActive("/dashboard/settings/mediawiki") ? "true" : undefined
            }
            aria-current={
              isActive("/dashboard/settings/mediawiki") ? "page" : undefined
            }
            className={styles.settings_list_button}
            onClick={onNavigate}
          >
            <div className={styles.settings_list_button_start}>
              <div className={styles.settings_list_icon}>
                <Code width="20px" height="20px" />
              </div>
              <div>Seja um editor no WikiStudy</div>
            </div>
          </Link>
        )}
      </nav>

      <div className={styles.settings_footer_group}>
        {/* <hr className={styles.settings_divider} /> */}
        <div
          className={`${styles.settings_list_button} ${styles.settings_theme_row}`}
        >
          <div>Tema</div>
          <Theme compact />
        </div>
        <form
          action={logout}
          onSubmit={() => reset()}
          className={styles.settings_logout_form}
        >
          <button type="submit" className={styles.settings_list_button}>
            <span className={styles.settings_list_label}>Sair</span>
            <div className={styles.settings_list_icon}>
              <Logout width="20px" height="20px" />
            </div>
          </button>
        </form>
      </div>
    </div>
  );
}
