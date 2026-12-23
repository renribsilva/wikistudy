"use client";

import { useEffect, useSyncExternalStore } from "react";
import styles from "./sidebar.module.css";
import { useSidebar, useSidebarNav } from "@/providers/sidebar-provider";
import { useUser } from "@/providers/user-provider";
import LeftPanelClose from "@/components/svg/sidebar/leftpanel-close";
import Link from "next/link";
import Login from "@/components/svg/sidebar/login";
import DockToRight from "@/components/svg/sidebar/dock-to-right";
import HomeButton from "../links/home-link";
import Theme from "../buttons/theme-button";
import PrimaryAuthLink from "../links/primary/primary-link";
import ProfileButton from "../buttons/profile-button";
import SidebarPanelOutlet from "./panels/panel-outlet";
import NotificationButton from "../buttons/notification-button";

function AppSidebar() {
  const {
    isMobileOpen,
    isMobile,
    isExpanded,
    toggleExpandSidebar,
    toggleHeaderSidebar,
  } = useSidebar();

  const { currentView, push, reset } = useSidebarNav();
  const { user } = useUser();

  useEffect(() => {
    if (!user) reset();
  }, [user, reset]);

  const isThemeMounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  const isAuthenticated = Boolean(user);
  const isProfileOpen = currentView.name === "profile";

  const isMobileDrawerOpen = Boolean(isMobile && isMobileOpen);

  const sidebarClass = [
    styles.sidebar_container,
    !isMobile && !isExpanded ? styles.sidebar_collapsed : "",
    isMobileDrawerOpen ? styles.sidebar_mobile_open : "",
  ]
    .filter(Boolean)
    .join(" ");

  const topperClass = styles.sidebar_header;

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

  // Navegar não muda o estado do sidebar: só fecha a gaveta no mobile.
  const handleHomeClick = () => {
    if (isMobileOpen) {
      toggleHeaderSidebar();
    }
  };

  const handleProfileNavigation = () => {
    if (isMobileOpen) {
      toggleHeaderSidebar();
    }
  };

  return (
    <section
      className={sidebarClass}
      inert={isMobile ? !isMobileDrawerOpen : false}
    >
      <div className={topperClass}>
        <Link
          href="/dashboard"
          className={styles.sidebar_brand_link}
          onClick={handleLogoClick}
        >
          <span className={styles.sidebar_brand_link_wiki}>Wiki</span>Study
        </Link>

        <button
          type="button"
          onClick={handleToggleClick}
          className={styles.sidebar_toggle_btn}
        >
          <span className={styles.sidebar_toggle_icon_default}>
            <DockToRight />
          </span>
          <span className={styles.sidebar_toggle_icon_hover}>
            <LeftPanelClose />
          </span>
        </button>
      </div>
      <SidebarPanelOutlet
        userEmail={user?.email}
        userRole={user?.role}
        onNavigate={handleProfileNavigation}
      />
      <div
        className={`${styles.sidebar_footer_section} ${
          isAuthenticated
            ? styles.sidebar_footer_auth
            : styles.sidebar_footer_guest
        }`}
      >
        {isAuthenticated ? (
          <div className={styles.sidebar_footer_auth_content}>
            <ProfileButton
              isAuthenticated={isAuthenticated}
              userName={user?.name ?? null}
              avatarFace={user?.avatarFace}
              isOpen={isProfileOpen}
              onClick={() =>
                isProfileOpen ? reset() : push({ name: "profile" })
              }
            />

            <NotificationButton />
          </div>
        ) : (
          <>
            <div className={styles.sidebar_guest_box}>
              <div className={styles.sidebar_guest_actions_row}>
                <div className={styles.sidebar_guest_actions_slot}>
                  {isThemeMounted && (
                    <HomeButton onNavigate={handleHomeClick} />
                  )}
                  <Theme />
                </div>
              </div>

              <div className={styles.sidebar_guest_copy}>
                Entre na sua conta para conectar ideias, fortalecer seus estudos
                e construir conhecimento livre e acessível.
              </div>
            </div>

            <div>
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
    </section>
  );
}

export default AppSidebar;
