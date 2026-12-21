"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./panels.module.css";
import EyeGlasses from "@/components/svg/sidebar/eye-glasses";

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
              <EyeGlasses width="20px" height="20px" />
            </div>
            <span className={styles.settings_list_label}>Conjugador Gules</span>
          </div>
        </Link>
      </nav>
    </div>
  );
}
