"use client";

import { useSidebar } from "@/providers/sidebar-provider";
import clsx from "clsx";
import styles from "./sidebar.module.css";

export function SidebarMain({ children }: { children: React.ReactNode }) {
  const { windowWidth, isMobile, isExpanded } = useSidebar();
  const isHydrated = windowWidth !== null;
  const isSemi = isHydrated && !isMobile && !isExpanded;
  const showExpanded = isHydrated && !isMobile && isExpanded;

  return (
    <main
      className={clsx(
        styles.layout_main,
        isSemi && styles.layout_main_semi,
        showExpanded && styles.layout_main_expanded,
      )}
    >
      {children}
    </main>
  );
}
