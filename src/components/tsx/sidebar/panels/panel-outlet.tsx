"use client";

import styles from "./panels.module.css";
import ProfilePanel from "./profile-panel";
import { useSidebarNav } from "@/providers/sidebar-provider";

interface SidebarPanelOutletProps {
  userEmail?: string | null;
  userRole?: string | null;
  onNavigate: () => void;
}

export default function SidebarPanelOutlet({
  userEmail,
  userRole,
  onNavigate,
}: SidebarPanelOutletProps) {
  const { currentView } = useSidebarNav();

  let panel: React.ReactNode = null;

  switch (currentView.name) {
    case "main":
      // Ainda não há painel principal: a área fica vazia, como hoje.
      panel = null;
      break;
    case "profile":
      panel = (
        <ProfilePanel
          userEmail={userEmail}
          userRole={userRole}
          onNavigate={onNavigate}
        />
      );
      break;
  }

  return <div className={styles.sidebar_vector_area}>{panel}</div>;
}
