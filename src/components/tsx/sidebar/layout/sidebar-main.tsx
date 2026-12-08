"use client";

import { useSidebar } from "@/providers/sidebar-provider";
import styles from "./sidebar-layout.module.css";

export function SidebarMain({ children }: { children: React.ReactNode }) {
  const { isMobile, isExpanded } = useSidebar();

  const mainClass = [
    styles.layout_main,
    !isMobile && !isExpanded ? styles.layout_main_collapsed : "",
  ]
    .filter(Boolean)
    .join(" ");

  return <main className={mainClass}>{children}</main>;
}
