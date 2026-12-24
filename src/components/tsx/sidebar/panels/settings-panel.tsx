"use client";

import { useCallback, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./panels.module.css";
import { logout } from "@/app/lib/session/actions";
import Logout from "@/components/svg/sidebar/logout";
import Palette from "@/components/svg/sidebar/palette";
import Code from "@/components/svg/sidebar/code";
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

  const listRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);

  const isActive = (href: string) => pathname === href;

  const moveIndicatorTo = useCallback((el: HTMLElement | null) => {
    const list = listRef.current;
    const indicator = indicatorRef.current;

    if (!list || !indicator) return;

    if (!el) {
      indicator.style.opacity = "0";
      return;
    }

    const listRect = list.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    const centerOffset = (elRect.height - indicator.offsetHeight) / 2;
    const y = elRect.top - listRect.top + list.scrollTop + centerOffset;

    indicator.style.transform = `translateY(${y}px)`;
    indicator.style.opacity = "1";
  }, []);

  const syncActiveIndicator = useCallback(() => {
    const activeEl =
      listRef.current?.querySelector<HTMLElement>(
        '.settings_list_button[data-active="true"]',
      ) ?? null;

    moveIndicatorTo(activeEl);
  }, [moveIndicatorTo]);

  useEffect(() => {
    syncActiveIndicator();
  }, [pathname, canBecomeCollaborator, syncActiveIndicator]);

  return (
    <div
      ref={listRef}
      className={styles.settings_list}
      onMouseLeave={syncActiveIndicator}
    >
      <span
        ref={indicatorRef}
        aria-hidden="true"
        className={styles.settings_indicator}
      />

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
          onMouseEnter={(e) => moveIndicatorTo(e.currentTarget)}
          onFocus={(e) => moveIndicatorTo(e.currentTarget)}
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
          onMouseEnter={(e) => moveIndicatorTo(e.currentTarget)}
          onFocus={(e) => moveIndicatorTo(e.currentTarget)}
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
          onMouseEnter={(e) => moveIndicatorTo(e.currentTarget)}
          onFocus={(e) => moveIndicatorTo(e.currentTarget)}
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
            onMouseEnter={(e) => moveIndicatorTo(e.currentTarget)}
            onFocus={(e) => moveIndicatorTo(e.currentTarget)}
            onClick={onNavigate}
          >
            <div className={styles.settings_list_button_start}>
              <div className={styles.settings_list_icon}>
                <Code width="20px" height="20px" />
              </div>
              <span className={styles.settings_list_label}>
                Seja um editor no WikiStudy
              </span>
            </div>
          </Link>
        )}

        <form
          action={logout}
          onSubmit={() => reset()}
          className={styles.settings_logout_form}
        >
          <button
            type="submit"
            className={styles.settings_list_button}
            onMouseEnter={(e) => moveIndicatorTo(e.currentTarget)}
            onFocus={(e) => moveIndicatorTo(e.currentTarget)}
          >
            <div className={styles.settings_list_button_start}>
              <div className={styles.settings_list_icon}>
                <Logout width="20px" height="20px" />
              </div>
              <span className={styles.settings_list_label}>Sair</span>
            </div>
          </button>
        </form>
      </nav>
    </div>
  );
}
