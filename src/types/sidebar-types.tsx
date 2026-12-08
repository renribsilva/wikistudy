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
