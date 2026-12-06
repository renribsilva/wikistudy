"use client";

import { useSidebar } from "@/providers/sidebar-provider";
import styles from "./buttons.module.css";
import LeftPanelOpen from "@/components/svg/leftpanel-open";

function MenuButton() {
  const { toggleHeaderSidebar } = useSidebar();

  return (
    <button className={styles.menu_button} onClick={toggleHeaderSidebar}>
      <LeftPanelOpen />
    </button>
  );
}

export default MenuButton;
