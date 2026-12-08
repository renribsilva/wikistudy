"use client";

import styles from "./panels.module.css";
import ProfilePanel from "./profile-panel";
import { useSidebarNav } from "@/providers/sidebar-provider";
import { useUser } from "@/providers/user-provider";
import type { SidebarView } from "@/types/sidebar-types";

// Painéis que só fazem sentido para quem está logado.
const PRIVATE_VIEWS: ReadonlySet<SidebarView["name"]> = new Set(["profile"]);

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
  const { user } = useUser();

  // Visitante nunca vê painel privado, mesmo que a pilha ainda aponte para ele.
  const view: SidebarView =
    !user && PRIVATE_VIEWS.has(currentView.name)
      ? { name: "main" }
      : currentView;

  let panel: React.ReactNode = null;

  switch (view.name) {
    case "main":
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
