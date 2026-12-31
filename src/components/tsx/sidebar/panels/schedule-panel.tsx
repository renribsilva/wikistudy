"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./panels.module.css";
import CalendarViewDay from "@/components/svg/sidebar/calendar-view-day";

interface SchedulePanelProps {
  onNavigate: () => void;
}

export default function SchedulePanel({ onNavigate }: SchedulePanelProps) {
  const pathname = usePathname();
  const isActive = (href: string) => pathname === href;

  return (
    <div className={styles.settings_list}>
      <nav
        aria-label="Menu do cronograma"
        className={styles.settings_list_items}
      >
        <Link
          href="/dashboard/schedule/today"
          data-active={isActive ? "true" : undefined}
          aria-current={isActive ? "page" : undefined}
          className={styles.settings_list_button}
          onClick={onNavigate}
        >
          <div className={styles.settings_list_button_start}>
            <div className={styles.settings_list_icon}>
              <CalendarViewDay width="20px" height="20px" />
            </div>

            <span className={styles.settings_list_label}>Hoje</span>
          </div>
        </Link>
      </nav>
    </div>
  );
}
