export type SidebarContextType = {
  // Estados
  isMobile: boolean;
  isReady: boolean; // era windowWidth: number | null
  isExpanded: boolean;
  isMobileOpen: boolean;
  is900: boolean;
  // Funções
  toggleExpandSidebar: () => void;
  toggleHeaderSidebar: () => void;
};

// Painéis internos do sidebar. Comece só com os que existem hoje;
// cada painel novo entra aqui como mais uma opção.
export type SidebarView =
  | { name: "main" }
  | { name: "profile" }
  | { name: "tools" }
  | { name: "schedule" };

export type SidebarNavContextType = {
  currentView: SidebarView;
  canGoBack: boolean;
  push: (view: SidebarView) => void;
  back: () => void;
  reset: () => void;
};
