"use client";

import styles from "./panels.module.css";
import { useSidebarNav } from "@/providers/sidebar-provider";
import { useUser } from "@/providers/user-provider";
import type { SidebarView } from "@/types/sidebar-types";
import MainPanel from "./main-panel";
import ChevronLeft from "@/components/svg/sidebar/chevron-left";
import SidebarSearch from "../search/sidebar-search";
import SettingsPanel from "./settings-panel";
import ToolsPanel from "./tools-panel";

const PRIVATE_VIEWS: ReadonlySet<SidebarView["name"]> = new Set(["profile"]);

const VIEW_TITLES: Record<SidebarView["name"], string> = {
  main: "Início",
  profile: "Configurações",
  tools: "Ferramentas",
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
        <SettingsPanel
          userEmail={userEmail}
          userRole={userRole}
          onNavigate={onNavigate}
        />
      );
      break;

    case "tools":
      panel = <ToolsPanel onNavigate={onNavigate} />;
      break;
  }

  return (
    <div className={styles.sidebar_vector_area}>
      <div className={styles.sidebar_search_area}>
        <SidebarSearch onNavigate={onNavigate} userRole={userRole} />
      </div>
      {view.name !== "main" &&
        (canGoBack ? (
          <div>
            <button
              type="button"
              onClick={back}
              className={styles.panel_header}
              aria-label={`${VIEW_TITLES[view.name]}: voltar ao painel anterior`}
            >
              <ChevronLeft />
              <span className={styles.panel_title}>
                {VIEW_TITLES[view.name]}
              </span>
              <span aria-hidden="true" />
            </button>
          </div>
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
