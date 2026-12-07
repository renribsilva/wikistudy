"use client";

import { useSyncExternalStore } from "react";
import styles from "./sidebar.module.css";
import { useSidebar } from "@/providers/sidebar-provider";
import LeftPanelClose from "@/components/svg/sidebar/leftpanel-close";
import LeftPanelOpen from "@/components/svg/sidebar/leftpanel-open";
import Link from "next/link";
import { useUser } from "@/providers/user-provider";
import DropdownProfile from "./dropdown-profile";
import Login from "@/components/svg/sidebar/login";
import DockToRight from "@/components/svg/sidebar/dock-to-right";
import HomeButton from "../../buttons/home-button";
import Theme from "../../buttons/theme-button";
import PrimaryAuthLink from "../../buttons/primary/primary-link";

function AppSidebar() {
  const {
    isReady,
    isMobileOpen,
    isSemiMobile,
    isMobile,
    isExpanded,
    toggleExpandSidebar,
    toggleHeaderSidebar,
  } = useSidebar();

  const isThemeMounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  const isMobileDrawerOpen = Boolean(isMobile && isMobileOpen);
  const isSemi = isReady && !isMobile && !isExpanded;
  const showExpandedUi = isReady && isExpanded;
  const isOpenOrExpanded = isMobile ? isMobileDrawerOpen : isExpanded;
  const { user } = useUser();
  const isAuthenticated = Boolean(user);

  const sidebarClass = [
    styles.sidebar_container,
    isSemi ? styles.sidebar_semi : "",
    showExpandedUi ? styles.sidebar_expanded : "",
    isMobileDrawerOpen ? styles.sidebar_mobile_open : "",
  ]
    .filter(Boolean)
    .join(" ");

  const topperClass = [
    styles.sidebar_header,
    isSemi ? styles.sidebar_header_semi : "",
    showExpandedUi ? styles.sidebar_header_expanded : "",
    isMobileDrawerOpen ? styles.sidebar_header_expanded : "",
  ]
    .filter(Boolean)
    .join(" ");

  const handleLogoClick = () => {
    if (isMobileOpen) {
      toggleHeaderSidebar();
    }
  };

  const handleAuthLinkClick = () => {
    if (isMobileOpen) {
      toggleHeaderSidebar();
    }
  };

  const handleToggleClick = () => {
    if (isMobile) {
      toggleHeaderSidebar();
    } else {
      toggleExpandSidebar();
    }
  };

  const handleHomeClick = () => {
    if (isMobileOpen) {
      toggleHeaderSidebar();
    }
    if (isExpanded && isSemiMobile) {
      toggleExpandSidebar();
    }
  };

  return (
    <aside
      className={sidebarClass}
      aria-hidden={isMobile ? !isMobileDrawerOpen : false}
    >
      <div className={topperClass}>
        <div className={styles.sidebar_brand_wrap}>
          <Link
            href="/"
            className={styles.sidebar_brand_link}
            onClick={handleLogoClick}
          >
            WikiStudy
          </Link>
        </div>
        <button
          type="button"
          onClick={handleToggleClick}
          aria-label={isOpenOrExpanded ? "Fechar sidebar" : "Abrir sidebar"}
          title={isOpenOrExpanded ? "Fechar sidebar" : "Abrir sidebar"}
          className={styles.sidebar_toggle_btn}
        >
          <span className={styles.sidebar_toggle_icon_default}>
            <DockToRight />
          </span>
          <span className={styles.sidebar_toggle_icon_hover}>
            {isOpenOrExpanded ? <LeftPanelClose /> : <LeftPanelOpen />}
          </span>
        </button>
      </div>
      <div></div>
      <div
        className={`${styles.sidebar_footer_section} ${
          isAuthenticated
            ? styles.sidebar_footer_auth
            : `${styles.sidebar_footer_guest} ${
                isSemi ? styles.sidebar_footer_guest_semi : ""
              }`
        }`}
      >
        {isAuthenticated ? (
          <DropdownProfile
            isAuthenticated={isAuthenticated}
            userName={user?.name ?? null}
            userEmail={user?.email}
            avatarFace={user?.avatarFace}
            userRole={user?.role}
          />
        ) : (
          <>
            <div
              className={`${styles.sidebar_guest_box} ${styles.sidebar_guest_box_expanded}`}
            >
              <div className={styles.sidebar_guest_actions_row}>
                <div className={styles.sidebar_guest_actions_slot}>
                  {isThemeMounted && (
                    <HomeButton onNavigate={handleHomeClick} />
                  )}
                  <Theme />
                </div>{" "}
              </div>

              <div className={styles.sidebar_guest_copy}>
                Entre na sua conta para conectar ideias, fortalecer seus estudos
                e construir conhecimento livre e acessível.
              </div>
            </div>

            <div className={styles.sidebar_guest_cta_expanded}>
              <PrimaryAuthLink
                href="/login"
                className={styles.sidebar_guest_login_btn}
                onClick={handleAuthLinkClick}
              >
                <span>Entrar</span>
              </PrimaryAuthLink>
            </div>

            <div className={styles.sidebar_guest_cta_compact}>
              <Link href="/login" onClick={handleAuthLinkClick}>
                <Login />
              </Link>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}

export default AppSidebar;
