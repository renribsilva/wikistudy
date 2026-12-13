export interface SearchPage {
  name: string;
  href: string;
  hasChildren?: boolean;
}

export const SEARCH_PAGES: SearchPage[] = [
  { name: "Início", href: "/dashboard" },
  { name: "Configurações", href: "/dashboard/settings", hasChildren: true },
  { name: "Conta", href: "/dashboard/settings/account" },
  { name: "Aparência", href: "/dashboard/settings/appearance" },
  { name: "MediaWiki", href: "/dashboard/settings/mediawiki" },
];

export const ROUTE_LABELS: Record<string, string> = {
  dashboard: "Início",
  account: "Conta",
  settings: "Configurações",
  appearance: "Aparência",
  mediawiki: "MediaWiki",
};

export function getPagePath(href: string) {
  return href
    .split("/")
    .filter(Boolean)
    .map((segment) => ROUTE_LABELS[segment] ?? segment)
    .join(" › ");
}
