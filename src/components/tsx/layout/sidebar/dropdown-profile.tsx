"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./sidebar.module.css";
import { logout } from "@/app/lib/session/actions";
import Link from "next/link";
import { useSidebar } from "@/providers/sidebar-provider";
import Logout from "@/components/svg/sidebar/logout";
import Home from "@/components/svg/home";
import Palette from "@/components/svg/sidebar/palette";
import Code from "@/components/svg/sidebar/code";
import Settings from "@/components/svg/sidebar/settings";
import { AvatarFace } from "../../routes/settings/face-index";
import Theme from "../../buttons/theme-button";

interface DropdownProfileProps {
  isAuthenticated?: boolean;
  userName: string | null;
  userEmail?: string | null;
  avatarFace?: number | string | null;
  userRole?: string | null;
}

function DropdownProfile({
  isAuthenticated = false,
  avatarFace,
  userRole,
  userName,
  userEmail,
}: DropdownProfileProps) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const { isMobileOpen, toggleHeaderSidebar } = useSidebar();

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
        if (isMobileOpen) {
          toggleHeaderSidebar();
        }
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen, isMobileOpen, toggleHeaderSidebar]);

  const handleToggleDropdown = () => {
    setIsOpen((prev) => !prev);
  };

  const handleItemDropdown = () => {
    if (isMobileOpen) {
      toggleHeaderSidebar();
    }
    setIsOpen(false);
  };

  // Só exibe quando autenticado e com role explícita diferente de
  // "colab" e "admin"
  const canBecomeCollaborator =
    isAuthenticated &&
    userRole != null &&
    userRole !== "colab" &&
    userRole !== "admin";

  const showUsername = Boolean(isAuthenticated && userName);

  return (
    <div className={styles.dropdown_container} ref={dropdownRef}>
      <button
        type="button"
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-label="Abrir menu do perfil"
        onClick={handleToggleDropdown}
        className={styles.dropdown_face}
      >
        <div>
          <AvatarFace faceId={isAuthenticated ? avatarFace : undefined} />
        </div>
        {showUsername && (
          <div className={styles.dropdown_username}>{userName}</div>
        )}
      </button>
      {isOpen && (
        <div className={styles.dropdown_list} role="menu">
          {isAuthenticated && (
            <>
              <div className={styles.dropdown_list_email}>{userEmail}</div>
              <hr className={styles.dropdown_divider} />
              <div>
                <Link
                  href="/"
                  className={styles.dropdown_list_button}
                  onClick={() => handleItemDropdown()}
                >
                  <div>Home</div>
                  <div className={styles.dropdown_list_icon}>
                    <Home width="21px" height="21px" />
                  </div>
                </Link>
                <Link
                  href="/dashboard/account/settings"
                  className={styles.dropdown_list_button}
                  onClick={() => handleItemDropdown()}
                >
                  <div>Configurações</div>
                  <div className={styles.dropdown_list_icon}>
                    <Settings width="20px" height="20px" />
                  </div>
                </Link>

                <Link
                  href="/dashboard/account/appearance"
                  className={styles.dropdown_list_button}
                  onClick={() => handleItemDropdown()}
                >
                  <div>Aparência</div>
                  <div className={styles.dropdown_list_icon}>
                    <Palette width="20px" height="20px" />
                  </div>
                </Link>
                {canBecomeCollaborator && (
                  <Link
                    href="/dashboard/account/colab"
                    className={styles.dropdown_list_button}
                    onClick={() => handleItemDropdown()}
                  >
                    <div>Seja um colaborador</div>
                    <div className={styles.dropdown_list_icon}>
                      <Code width="20px" height="20px" />
                    </div>
                  </Link>
                )}
                <div
                  className={`${styles.dropdown_list_button} ${styles.dropdown_theme_row}`}
                >
                  <div>Tema</div>
                  <div>
                    <Theme compact />
                  </div>
                </div>
              </div>
              <div className={styles.dropdown_footer_group}>
                <hr className={styles.dropdown_divider} />
                <form action={logout} className={styles.dropdown_logout_form}>
                  <button type="submit" className={styles.dropdown_list_button}>
                    <div>Sair</div>
                    <div className={styles.dropdown_list_icon}>
                      <Logout width="20px" height="20px" />
                    </div>
                  </button>
                </form>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default DropdownProfile;
