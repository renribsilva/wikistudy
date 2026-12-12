"use client";

import styles from "./panels.module.css";
import ProfilePanel from "./profile-panel";
import { useSidebarNav } from "@/providers/sidebar-provider";
import { useUser } from "@/providers/user-provider";
import type { SidebarView } from "@/types/sidebar-types";
import MainPanel from "./main-panel";

// Painéis que só fazem sentido para quem está logado.
const PRIVATE_VIEWS: ReadonlySet<SidebarView["name"]> = new Set(["profile"]);
//
// Título exibido no cabeçalho de cada painel.
const VIEW_TITLES: Record<SidebarView["name"], string> = {
  main: "Início",
  profile: "Perfil",
};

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
  const { user } = useUser();
  const { currentView, back, canGoBack } = useSidebarNav();

  // Visitante nunca vê painel privado, mesmo que a pilha ainda aponte para ele.
  const view: SidebarView =
    !user && PRIVATE_VIEWS.has(currentView.name)
      ? { name: "main" }
      : currentView;

  let panel: React.ReactNode = null;

  switch (view.name) {
    case "main":
      panel = <MainPanel onNavigate={onNavigate} />;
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

  return (
    <div className={styles.sidebar_vector_area}>
      {view.name !== "main" &&
        (canGoBack ? (
          <button
            type="button"
            onClick={back}
            className={styles.panel_header}
            aria-label={`${VIEW_TITLES[view.name]}: voltar ao painel anterior`}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className={styles.panel_back_icon}
            >
              <path d="M15 18l-6-6 6-6" />
            </svg>
            <span className={styles.panel_title}>{VIEW_TITLES[view.name]}</span>
            <span aria-hidden="true" />
          </button>
        ) : (
          <div className={styles.panel_header}>
            <span aria-hidden="true" />
            <span className={styles.panel_title}>{VIEW_TITLES[view.name]}</span>
            <span aria-hidden="true" />
          </div>
        ))}
      {panel}
    </div>
  );
}
