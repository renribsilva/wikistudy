"use client";

import { useSidebar } from "@/providers/sidebar-provider";
import styles from "./buttons.module.css";
import LeftPanelOpen from "@/components/svg/sidebar/leftpanel-open";
import DockToRight from "@/components/svg/sidebar/dock-to-right";

function MenuButton() {
  const { toggleHeaderSidebar } = useSidebar();

  return (
    <button
      type="button"
      className={styles.menu_button}
      onClick={toggleHeaderSidebar}
      aria-label="Abrir menu"
    >
      <span className={styles.menu_icon_default}>
        <DockToRight />
      </span>
      <span className={styles.menu_icon_hover}>
        <LeftPanelOpen />
      </span>
    </button>
  );
}

export default MenuButton;
