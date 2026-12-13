"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./panels.module.css";
import Dashboard from "@/components/svg/sidebar/dashboard";

interface MainPanelProps {
  onNavigate: () => void;
}

export default function MainPanel({ onNavigate }: MainPanelProps) {
  const pathname = usePathname();

  const isActive = (href: string) => pathname === href;

  return (
    <div className={styles.main_panel}>
      <div className={styles.settings_list}>
        <nav aria-label="Menu principal" className={styles.settings_list_items}>
          <Link
            href="/dashboard"
            data-active={isActive("/dashboard") ? "true" : undefined}
            aria-current={isActive("/dashboard") ? "page" : undefined}
            className={styles.settings_list_button}
            onClick={onNavigate}
          >
            <div className={styles.settings_list_icon}>
              <Dashboard width="20px" height="20px" />
            </div>
            <span className={styles.settings_list_label}>Início</span>
          </Link>
        </nav>
      </div>
    </div>
  );
}
