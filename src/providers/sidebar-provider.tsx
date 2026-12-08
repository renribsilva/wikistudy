"use client";

import { useMediaQuery } from "@/hooks/use-media-query";
import { SidebarContextType } from "@/types/sidebar-types";
import {
  createContext,
  use,
  useEffect,
  useState,
  useSyncExternalStore,
  ReactNode,
} from "react";

const MOBILE_QUERY = "(max-width: 720px)";
const IS900 = "(max-width: 900px)";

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
  const is900 = useMediaQuery(IS900);

  const isReady = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  const [isExpanded, setIsExpanded] = useState(true);
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  useEffect(() => {
    document.body.style.overflow = isMobile && isMobileOpen ? "hidden" : "";

    return () => {
      document.body.style.overflow = "";
    };
  }, [isMobile, isMobileOpen]);

  const toggleExpandSidebar = (): void => {
    if (isMobile) return;
    setIsExpanded((prev) => !prev);
  };

  const toggleHeaderSidebar = (): void => {
    if (!isMobile) return;
    setIsMobileOpen((prev) => !prev);
  };

  return (
    <SidebarContext
      value={{
        isReady,
        isMobile,
        isExpanded: !isMobile && isExpanded,
        isMobileOpen: isMobile && isMobileOpen,
        is900: is900,
        toggleExpandSidebar,
        toggleHeaderSidebar,
      }}
    >
      {children}
    </SidebarContext>
  );
};
