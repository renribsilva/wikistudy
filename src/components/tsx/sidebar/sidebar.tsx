"use client";

import styles from "./sidebar.module.css";
import { useSidebar } from "@/providers/sidebar-provider";
import LeftPanelClose from "@/components/svg/leftpanel-close";
import LeftPanelOpen from "@/components/svg/leftpanel-open";
import Link from "next/link";

function AppSidebar() {
  const {
    isMobileOpen,
    isMobile,
    isExpanded,
    toggleExpandSidebar,
    toggleHeaderSidebar,
  } = useSidebar();

  const isMobileDrawerOpen = Boolean(isMobile && isMobileOpen);
  const isSemi = !isMobile && !isExpanded;

  const sidebarClass = [
    styles.appsidebar_container,
    isSemi ? styles.appsidebar_semi_expanded : "",
    isMobileDrawerOpen ? styles.appsidebar_mobile_open : "",
  ]
    .filter(Boolean)
    .join(" ");

  const topperClass = [
    styles.appsidebar_topper,
    isSemi ? styles.appsidebar_topper_semi : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <aside
      className={sidebarClass}
      aria-hidden={isMobile ? !isMobileDrawerOpen : false}
    >
      {(!isMobile || isExpanded) && (
        <div className={topperClass}>
          {isExpanded && (
            <div className={styles.appheader_wikilogo_container}>
              <Link
                href="/"
                className={styles.appheader_wikilogo}
                onClick={isMobileOpen && toggleHeaderSidebar}
              >
                WikiStudy
              </Link>
            </div>
          )}
          <button
            type="button"
            onClick={toggleExpandSidebar}
            aria-label={isExpanded ? "Recolher sidebar" : "Expandir sidebar"}
            title={isExpanded ? "Recolher sidebar" : "Expandir sidebar"}
            className={styles.appsidebar_toggle_btn}
          >
            {isExpanded ? <LeftPanelClose /> : <LeftPanelOpen />}
          </button>
        </div>
      )}
      <div className={styles.appsidebar_navbar}></div>
      <div className={styles.appsidebar_hr_box}></div>
    </aside>
  );
}

export default AppSidebar;
