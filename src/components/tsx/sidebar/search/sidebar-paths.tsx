import { SidebarView } from "@/types/sidebar-types";

export interface SearchPage {
  name: string;
  href: string;
  hasChildren?: boolean;
}

export const VIEW_TITLES: Record<SidebarView["name"], string> = {
  main: "Início",
  profile: "Configurações",
  tools: "Ferramentas",
  schedule: "Cronograma",
};

export const SEARCH_PAGES: SearchPage[] = [
  { name: "Início", href: "/dashboard" },
  //SETTINGS
  { name: "Configurações", href: "/dashboard/settings", hasChildren: true },
  { name: "Conta", href: "/dashboard/settings/account" },
  { name: "Aparência", href: "/dashboard/settings/appearance" },
  { name: "MediaWiki", href: "/dashboard/settings/mediawiki" },
  //TOOLS
  { name: "Ferramentas", href: "/dashboard/tools" },
  { name: "Conjugador Gules", href: "/dashboard/tools/gules" },
  { name: "Wikcionário", href: "/dashboard/tools/wiktionary" },
  //NOTIFICATIONS
  { name: "Notificações", href: "/dashboard/notifications" },
  //SCHEDULE
  { name: "Cronograma", href: "/dashboard/schedule" },
];

export const ROUTE_LABELS: Record<string, string> = {
  dashboard: "Início",
  //SETTINGS
  account: "Conta",
  settings: "Configurações",
  appearance: "Aparência",
  mediawiki: "MediaWiki",
  //TOOLS
  tools: "Ferramentas",
  gules: "Conjugador Gules",
  wiktionary: "Wikcionário",
  //NOTIFICATIONS
  notifications: "Notificações",
  //SCHEDULE
  schedule: "Cronograma",
};

export function getPagePath(href: string) {
  return href
    .split("/")
    .filter(Boolean)
    .map((segment) => ROUTE_LABELS[segment] ?? segment)
    .join(" › ");
}
