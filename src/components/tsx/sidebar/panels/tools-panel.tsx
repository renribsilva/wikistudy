"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./panels.module.css";
import WiktionarySmall from "@/components/svg/brands/wiktionary-small";
import Gules from "@/components/svg/brands/gules";

interface ProfilePanelProps {
  userEmail?: string | null;
  userRole?: string | null;
  onNavigate: () => void;
}

export default function ToolsPanel({ onNavigate }: ProfilePanelProps) {
  const pathname = usePathname();

  const isActive = (href: string) => pathname === href;

  return (
    <div className={styles.settings_list}>
      <nav aria-label="Menu do perfil" className={styles.settings_list_items}>
        <Link
          href="/dashboard/tools/gules"
          data-active={isActive("/dashboard/tools/gules") ? "true" : undefined}
          aria-current={isActive("/dashboard/tools/gules") ? "page" : undefined}
          className={styles.settings_list_button}
          onClick={onNavigate}
        >
          <div className={styles.settings_list_button_start}>
            <div className={styles.settings_list_icon}>
              <Gules width="20px" height="20px" color="none" />
            </div>
            <span className={styles.settings_list_label}>Conjugador Gules</span>
          </div>
        </Link>
        <Link
          href="/dashboard/tools/wiktionary"
          data-active={
            isActive("/dashboard/tools/wiktionary") ? "true" : undefined
          }
          aria-current={
            isActive("/dashboard/tools/wiktionary") ? "page" : undefined
          }
          className={styles.settings_list_button}
          onClick={onNavigate}
        >
          <div className={styles.settings_list_button_start}>
            <div className={styles.settings_list_icon}>
              <WiktionarySmall width="18px" height="18px" />
            </div>
            <span className={styles.settings_list_label}>Wikcionário</span>
          </div>
        </Link>
      </nav>
    </div>
  );
}
