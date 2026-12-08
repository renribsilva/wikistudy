"use client";

import { useState, useSyncExternalStore } from "react";
import styles from "./sidebar.module.css";
import { useSidebar } from "@/providers/sidebar-provider";
import { useUser } from "@/providers/user-provider";
import LeftPanelClose from "@/components/svg/sidebar/leftpanel-close";
import Link from "next/link";
import Login from "@/components/svg/sidebar/login";
import DockToRight from "@/components/svg/sidebar/dock-to-right";
import HomeButton from "../../buttons/home-button";
import Theme from "../../buttons/theme-button";
import PrimaryAuthLink from "../../buttons/primary/primary-link";
import ProfileButton from "../../buttons/profile-button";
import SidebarVectorArea from "../../sidebar/nests/sidebar-vector-nests";

function AppSidebar() {
  const {
    isMobileOpen,
    isMobile,
    isExpanded,
    toggleExpandSidebar,
    toggleHeaderSidebar,
  } = useSidebar();

  const { user } = useUser();

  const isThemeMounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  const isAuthenticated = Boolean(user);
  const [isProfileOpen, setIsProfileOpen] = useState(false);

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

  const handleHomeClick = () => {
    if (isMobileOpen) {
      toggleHeaderSidebar();
    }

    if (isExpanded) {
      toggleExpandSidebar();
    }
  };

  const handleProfileNavigation = () => {
    setIsProfileOpen(false);

    if (isMobileOpen) {
      toggleHeaderSidebar();
    }
  };

  return (
    <aside
      className={sidebarClass}
      aria-hidden={isMobile ? !isMobileDrawerOpen : false}
    >
      <div className={topperClass}>
        <Link
          href="/"
          className={styles.sidebar_brand_link}
          onClick={handleLogoClick}
        >
          WikiStudy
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
      <SidebarVectorArea
        isOpen={isProfileOpen}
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
          <>
            <ProfileButton
              isAuthenticated={isAuthenticated}
              userName={user?.name ?? null}
              avatarFace={user?.avatarFace}
              isOpen={isProfileOpen}
              onClick={() => setIsProfileOpen((prev) => !prev)}
            />
          </>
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
    </aside>
  );
}

export default AppSidebar;
