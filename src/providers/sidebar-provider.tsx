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
  useMemo,
  useCallback,
} from "react";

const MOBILE_QUERY = "(max-width: 720px)";
const IS900 = "(max-width: 900px)";
const NAV_STORAGE_KEY = "sidebar-navigation";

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

let navigationSnapshot: NavState | null = null;
let navigationInitialized = false;

const navigationListeners = new Set<() => void>();

function emitNavigationChange() {
  navigationListeners.forEach((listener) => listener());
}

function subscribeNavigation(callback: () => void) {
  navigationListeners.add(callback);

  if (!navigationInitialized) {
    try {
      const savedNav = localStorage.getItem(NAV_STORAGE_KEY);

      if (savedNav) {
        const parsedNav = JSON.parse(savedNav) as NavState;

        if (
          Array.isArray(parsedNav.stack) &&
          parsedNav.stack.length > 0 &&
          parsedNav.stack[0]?.name === "main"
        ) {
          navigationSnapshot = parsedNav;
        } else {
          navigationSnapshot = INITIAL_NAV;
        }
      } else {
        navigationSnapshot = INITIAL_NAV;
      }
    } catch {
      localStorage.removeItem(NAV_STORAGE_KEY);
      navigationSnapshot = INITIAL_NAV;
    }

    navigationInitialized = true;
    callback();
  }

  return () => {
    navigationListeners.delete(callback);
  };
}

function getNavigationSnapshot() {
  return navigationSnapshot;
}

function getNavigationServerSnapshot() {
  return null;
}

function dispatchNavigation(action: NavAction) {
  if (!navigationSnapshot) return;

  const nextState = navReducer(navigationSnapshot, action);

  if (nextState === navigationSnapshot) return;

  navigationSnapshot = nextState;

  try {
    localStorage.setItem(NAV_STORAGE_KEY, JSON.stringify(nextState));
  } catch {
    // A navegação continua funcionando mesmo se o armazenamento falhar.
  }

  emitNavigationChange();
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

  const nav = useSyncExternalStore(
    subscribeNavigation,
    getNavigationSnapshot,
    getNavigationServerSnapshot,
  );

  const [isExpanded, setIsExpanded] = useState(true);
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  const push = useCallback((view: SidebarView) => {
    dispatchNavigation({ type: "push", view });
  }, []);

  const back = useCallback(() => {
    dispatchNavigation({ type: "back" });
  }, []);

  const reset = useCallback(() => {
    dispatchNavigation({ type: "reset" });
  }, []);

  const navValue = useMemo<SidebarNavContextType>(
    () => ({
      currentView: nav?.stack[nav.stack.length - 1] ?? INITIAL_NAV.stack[0],
      canGoBack: (nav?.stack.length ?? 0) > 1,
      push,
      back,
      reset,
    }),
    [nav, push, back, reset],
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

  if (!nav) return null;

  return (
    <SidebarContext
      value={{
        isReady,
        isMobile,
        isExpanded: !isMobile && isExpanded,
        isMobileOpen: isMobile && isMobileOpen,
        is900,
        toggleExpandSidebar,
        toggleHeaderSidebar,
      }}
    >
      <SidebarNavContext value={navValue}>{children}</SidebarNavContext>
    </SidebarContext>
  );
};
