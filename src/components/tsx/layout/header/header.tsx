"use client";

import styles from "./header.module.css";
import { useSidebar } from "@/providers/sidebar-provider";
import { useUser } from "@/providers/user-provider";
import MenuButton from "../../buttons/menu-button";
import PrimaryAuthLink from "../../buttons/primary/primary-link";

function AppHeader() {
  const { isMobile, isExpanded } = useSidebar();
  const { user } = useUser();

  const isAuthenticated = Boolean(user);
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
      <div className={styles.appheader_left}>
        {isMobile && (
          <div className={styles.appheader_menu_container}>
            <MenuButton />
          </div>
        )}
      </div>

      <div className={styles.appheader_actions}>
        {!isAuthenticated && (
          <>
            <PrimaryAuthLink
              href="/login"
              className={styles.appheader_login_btn}
            >
              Entrar
            </PrimaryAuthLink>
            <PrimaryAuthLink href="/signup">Criar conta</PrimaryAuthLink>
          </>
        )}
      </div>
    </section>
  );
}

export default AppHeader;
