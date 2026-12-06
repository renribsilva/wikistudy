"use client";

import { SidebarContextType } from "@/types/sidebar-types";
import { useMediaQuery } from "@/hooks/use-media-query";
import {
  createContext,
  use,
  useEffect,
  useState,
  useSyncExternalStore,
  ReactNode,
} from "react";

const MOBILE_QUERY = "(max-width: 720px)";
const SEMI_QUERY = "(min-width: 721px) and (max-width: 900px)";

const SidebarContext = createContext<SidebarContextType | undefined>(undefined);

export const useSidebar = () => {
  const context = use(SidebarContext);

  if (!context) {
    throw new Error("useSidebar must be used within a SidebarProvider");
  }

  return context;
};

export const SidebarProvider = ({ children }: { children: ReactNode }) => {
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const isSemiMobile = useMediaQuery(SEMI_QUERY);
  const breakpoint = isMobile ? "mobile" : isSemiMobile ? "semi" : "desktop";

  // false no servidor e na hidratação, true depois
  const isReady = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  // Só o que o usuário escolheu; null = segue o padrão da faixa
  const [expandedOverride, setExpandedOverride] = useState<boolean | null>(
    null,
  );
  const [mobileOpen, setMobileOpen] = useState(false);

  // Ao cruzar um breakpoint, descarta a escolha anterior e fecha o drawer
  const [prevBreakpoint, setPrevBreakpoint] = useState(breakpoint);
  if (prevBreakpoint !== breakpoint) {
    setPrevBreakpoint(breakpoint);
    setExpandedOverride(null);
    setMobileOpen(false);
  }

  const isExpanded = isMobile
    ? false
    : (expandedOverride ?? breakpoint === "desktop");
  const isMobileOpen = isMobile && mobileOpen;

  useEffect(() => {
    document.body.style.overflow = isMobileOpen ? "hidden" : "unset";
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isMobileOpen]);

  const toggleExpandSidebar = (): void => {
    if (isMobile) return;
    setExpandedOverride(!isExpanded);
  };

  const toggleHeaderSidebar = (): void => {
    setMobileOpen((prev) => !prev);
  };

  return (
    <SidebarContext
      value={{
        isReady,
        isMobile,
        isSemiMobile,
        isExpanded,
        isMobileOpen,
        toggleExpandSidebar,
        toggleHeaderSidebar,
      }}
    >
      {children}
    </SidebarContext>
  );
};
