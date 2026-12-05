"use client";

import styles from "./header.module.css";
import { useSidebar } from "@/providers/sidebar-provider";
import MenuButton from "../buttons/menu-button";

function AppHeader() {
  const { isMobile, isExpanded } = useSidebar();

  const isSemi = !isMobile && !isExpanded;

  const topperClass = [
    styles.appheader_container,
    isMobile ? styles.appheader_container_mobile : "",
    isSemi ? styles.appheader_container_semi : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <section className={topperClass}>
      {isMobile && (
        <div className={styles.appheader_menu_container}>
          <MenuButton />
        </div>
      )}
    </section>
  );
}

export default AppHeader;
