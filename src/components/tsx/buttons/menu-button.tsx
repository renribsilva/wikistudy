"use client";

import { useSidebar } from "@/providers/sidebar-provider";
import styles from "./buttons.module.css";
import LeftPanelOpen from "@/components/svg/sidebar/leftpanel-open";
import DockToRight from "@/components/svg/sidebar/dock-to-right";

function MenuButton() {
  const { isMobile, toggleHeaderSidebar, toggleExpandSidebar } = useSidebar();

  const handleClick = () => {
    if (isMobile) {
      toggleHeaderSidebar();
    } else {
      toggleExpandSidebar();
    }
  };

  return (
    <button
      type="button"
      className={styles.menu_button}
      onClick={handleClick}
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
