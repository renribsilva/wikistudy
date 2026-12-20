"use client";

import { AvatarFace } from "../routes/dashboard/settings/account/face-index";
import styles from "./buttons.module.css";

interface ProfileButtonProps {
  isAuthenticated?: boolean;
  userName: string | null;
  avatarFace?: number | string | null;
  isOpen: boolean;
  onClick: () => void;
}

export default function ProfileButton({
  isAuthenticated = false,
  userName,
  avatarFace,
  isOpen,
  onClick,
}: ProfileButtonProps) {
  const showUsername = Boolean(isAuthenticated && userName);

  return (
    <button
      type="button"
      aria-expanded={isOpen}
      aria-label="Abrir menu do perfil"
      onClick={onClick}
      className={styles.settings_face}
    >
      <div className={styles.settings_face_avatar}>
        <AvatarFace faceId={isAuthenticated ? avatarFace : undefined} />
      </div>

      {showUsername && (
        <div className={styles.settings_username} title={userName ?? undefined}>
          {userName}
        </div>
      )}
    </button>
  );
}
