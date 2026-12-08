"use client";

import styles from "./sidebar-nests.module.css";
import SidebarProfile from "./sidebar-profile";

interface SidebarVectorAreaProps {
  isOpen: boolean;
  userEmail?: string | null;
  userRole?: string | null;
  onNavigate: () => void;
}

export default function SidebarVectorArea({
  isOpen,
  userEmail,
  userRole,
  onNavigate,
}: SidebarVectorAreaProps) {
  return (
    <div className={styles.sidebar_vector_area}>
      {isOpen && (
        <SidebarProfile
          userEmail={userEmail}
          userRole={userRole}
          onNavigate={onNavigate}
        />
      )}
    </div>
  );
}
