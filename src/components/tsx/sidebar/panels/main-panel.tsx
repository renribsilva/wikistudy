"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./panels.module.css";
import Home from "@/components/svg/home";
import SidebarSearch from "../search/sidebar-search";

interface MainPanelProps {
  onNavigate: () => void;
  userRole?: string | null;
}

export default function MainPanel({ onNavigate, userRole }: MainPanelProps) {
  const pathname = usePathname();

  const isActive = (href: string) => pathname === href;

  return (
    <div className={styles.main_panel}>
      <SidebarSearch onNavigate={onNavigate} userRole={userRole} />

      <div className={styles.profile_list}>
        <nav aria-label="Menu principal" className={styles.profile_list_items}>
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
            <div>Início</div>
          </Link>
        </nav>
      </div>
    </div>
  );
}
