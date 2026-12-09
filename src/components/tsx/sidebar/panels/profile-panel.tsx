"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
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
  const pathname = usePathname();
  const canBecomeCollaborator =
    userRole != null && userRole !== "colab" && userRole !== "admin";
  const { reset } = useSidebarNav();

  const isActive = (href: string) => pathname === href;

  return (
    <div className={styles.profile_list}>
      <nav aria-label="Menu do perfil" className={styles.profile_list_items}>
        <Link
          href="/dashboard"
          data-active={isActive("/dashboard") ? "true" : undefined}
          aria-current={isActive("/dashboard") ? "page" : undefined}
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
          data-active={
            isActive("/dashboard/account/settings") ? "true" : undefined
          }
          aria-current={
            isActive("/dashboard/account/settings") ? "page" : undefined
          }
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
          data-active={
            isActive("/dashboard/account/appearance") ? "true" : undefined
          }
          aria-current={
            isActive("/dashboard/account/appearance") ? "page" : undefined
          }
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
            data-active={
              isActive("/dashboard/account/colab") ? "true" : undefined
            }
            aria-current={
              isActive("/dashboard/account/colab") ? "page" : undefined
            }
            className={styles.profile_list_button}
            onClick={onNavigate}
          >
            <div className={styles.profile_list_icon}>
              <Code width="20px" height="20px" />
            </div>
            <div>Seja um colaborador</div>
          </Link>
        )}
      </nav>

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
