"use client";

import { useMediaQuery } from "@/hooks/use-media-query";
import {
  SidebarContextType,
  SidebarNavContextType,
  SidebarView,
} from "@/types/sidebar-types";
import {
  createContext,
  use,
  useEffect,
  useState,
  useSyncExternalStore,
  ReactNode,
  useReducer,
  useMemo,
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
type NavState = { stack: SidebarView[] };

type NavAction =
  { type: "push"; view: SidebarView } | { type: "back" } | { type: "reset" };

const INITIAL_NAV: NavState = { stack: [{ name: "main" }] };

function navReducer(state: NavState, action: NavAction): NavState {
  switch (action.type) {
    case "push": {
      const top = state.stack[state.stack.length - 1];
      // Evita empilhar o mesmo painel duas vezes seguidas.
      if (JSON.stringify(top) === JSON.stringify(action.view)) return state;
      return { stack: [...state.stack, action.view] };
    }
    case "back":
      return state.stack.length > 1
        ? { stack: state.stack.slice(0, -1) }
        : state;
    case "reset":
      return INITIAL_NAV;
  }
}

const SidebarNavContext = createContext<SidebarNavContextType | undefined>(
  undefined,
);

export const useSidebarNav = () => {
  const context = use(SidebarNavContext);

  if (!context) {
    throw new Error("useSidebarNav must be used within a SidebarProvider");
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
  const [nav, dispatch] = useReducer(navReducer, INITIAL_NAV);

  const navValue = useMemo<SidebarNavContextType>(
    () => ({
      currentView: nav.stack[nav.stack.length - 1],
      canGoBack: nav.stack.length > 1,
      push: (view) => dispatch({ type: "push", view }),
      back: () => dispatch({ type: "back" }),
      reset: () => dispatch({ type: "reset" }),
    }),
    [nav],
  );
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
      <SidebarNavContext value={navValue}>{children}</SidebarNavContext>
    </SidebarContext>
  );
};
