"use client";

import styles from "./sidebar.module.css";
import { useSidebar } from "@/providers/sidebar-provider";
import LeftPanelClose from "@/components/svg/leftpanel-close";
import LeftPanelOpen from "@/components/svg/leftpanel-open";
import Link from "next/link";
import { useUser } from "@/providers/user-provider";
import DropdownProfile from "./dropdown-profile";
import Login from "@/components/svg/login";

function AppSidebar() {
  const {
    windowWidth,
    isMobileOpen,
    isMobile,
    isExpanded,
    toggleExpandSidebar,
    toggleHeaderSidebar,
  } = useSidebar();

  const isHydrated = windowWidth !== null;
  const isMobileDrawerOpen = Boolean(isMobile && isMobileOpen);
  const isSemi = isHydrated && !isMobile && !isExpanded;
  const showExpandedUi = isHydrated && isExpanded;
  const isOpenOrExpanded = isMobile ? isMobileDrawerOpen : isExpanded;

  const { user } = useUser();
  const isAuthenticated = Boolean(user);

  const sidebarClass = [
    styles.appsidebar_container,
    isSemi ? styles.appsidebar_semi_expanded : "",
    showExpandedUi ? styles.appsidebar_expanded : "",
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

  return (
    <aside
      className={sidebarClass}
      aria-hidden={isMobile ? !isMobileDrawerOpen : false}
    >
      {(isMobileDrawerOpen || isExpanded || isSemi) && (
        <div className={topperClass}>
          {(isExpanded || isMobileDrawerOpen) && (
            <div className={styles.appsidebar_wikilogo_container}>
              <Link
                href="/"
                className={styles.appsidebar_wikilogo}
                onClick={handleLogoClick}
              >
                WikiStudy
              </Link>
            </div>
          )}
          <button
            type="button"
            onClick={handleToggleClick}
            aria-label={isOpenOrExpanded ? "Fechar sidebar" : "Abrir sidebar"}
            title={isOpenOrExpanded ? "Fechar sidebar" : "Abrir sidebar"}
            className={styles.appsidebar_toggle_btn}
          >
            {isOpenOrExpanded ? <LeftPanelClose /> : <LeftPanelOpen />}
          </button>
        </div>
      )}
      <div className={styles.appsidebar_navbar} />
      <div className={styles.appsidebar_hr_box} />
      <div
        className={`${styles.appsidebar_dropdown_wrap} ${
          isAuthenticated
            ? styles.appsidebar_dropdown_auth
            : styles.appsidebar_dropdown_guest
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
            {(showExpandedUi || isMobileOpen) && (
              <div className={styles.appsidebar_login}>
                Entre na sua conta para conectar ideias, fortalecer seus estudos
                e construir conhecimento livre e acessível.
              </div>
            )}
            {showExpandedUi || isMobileOpen ? (
              <div className={styles.dropdown_auth_actions}>
                <Link
                  href="/login"
                  className={styles.dropdown_auth_login}
                  onClick={handleAuthLinkClick}
                >
                  <span className={styles.auth_label}>Entrar</span>
                </Link>
              </div>
            ) : (
              <div className={styles.dropdown_auth_actions}>
                <Link href="/login" onClick={handleAuthLinkClick}>
                  <Login />
                </Link>
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
}

export default AppSidebar;
