"use client";

import { useSidebar } from "@/providers/sidebar-provider";
import clsx from "clsx";
import styles from "./sidebar.module.css";

export function SidebarMain({ children }: { children: React.ReactNode }) {
  const { isMobile, isExpanded } = useSidebar();
  const isSemi = isMobile !== true && !isExpanded;

  return (
    <main
      className={clsx(
        styles.layout_main,
        isSemi && styles.layout_main_semi,
        isExpanded && styles.layout_main_expanded,
      )}
    >
      {children}
    </main>
  );
}
