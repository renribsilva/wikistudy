"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./panels.module.css";
import Dashboard from "@/components/svg/sidebar/dashboard";
import GardenCart from "@/components/svg/sidebar/garden-cart";
import ChevronRight from "@/components/svg/sidebar/chevron-right";
import { useSidebarNav } from "@/providers/sidebar-provider";
import CalendarToday from "@/components/svg/sidebar/calendar-today";

interface MainPanelProps {
  onNavigate: () => void;
}

export default function MainPanel({ onNavigate }: MainPanelProps) {
  const pathname = usePathname();
  const { push } = useSidebarNav();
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
            <div className={styles.settings_list_button_start}>
              <div className={styles.settings_list_icon}>
                <Dashboard width="20px" height="20px" />
              </div>
              <span className={styles.settings_list_label}>Início</span>
            </div>
          </Link>
          <Link
            href="/dashboard/schedule"
            data-active={isActive("/dashboard/schedule") ? "true" : undefined}
            aria-current={isActive("/dashboard/schedule") ? "page" : undefined}
            className={styles.settings_list_button}
            onClick={() => {
              push({ name: "schedule" });
              onNavigate();
            }}
          >
            <div className={styles.settings_list_button_start}>
              <div className={styles.settings_list_icon}>
                <CalendarToday width="20px" height="20px" />
              </div>
              <span className={styles.settings_list_label}>Cronograma</span>
            </div>
            <div>
              <ChevronRight />
            </div>
          </Link>

          <Link
            href="/dashboard/tools"
            data-active={isActive("/dashboard/tools") ? "true" : undefined}
            aria-current={isActive("/dashboard/tools") ? "page" : undefined}
            className={styles.settings_list_button}
            onClick={() => {
              push({ name: "tools" });
              onNavigate();
            }}
          >
            <div className={styles.settings_list_button_start}>
              <div className={styles.settings_list_icon}>
                <GardenCart width="20px" height="20px" />
              </div>
              <span className={styles.settings_list_label}>Ferramentas</span>
            </div>
            <div>
              <ChevronRight />
            </div>
          </Link>
        </nav>
      </div>
    </div>
  );
}
