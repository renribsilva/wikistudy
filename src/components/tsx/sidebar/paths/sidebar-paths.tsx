export interface SearchPage {
  name: string;
  href: string;
  hasChildren?: boolean;
}

export const SEARCH_PAGES: SearchPage[] = [
  { name: "Início", href: "/dashboard" },
  { name: "Conta", href: "/dashboard/account", hasChildren: true },
  { name: "Configurações", href: "/dashboard/account/settings" },
  { name: "Aparência", href: "/dashboard/account/appearance" },
  { name: "Colaborador", href: "/dashboard/account/colab" },
];

export const ROUTE_LABELS: Record<string, string> = {
  dashboard: "Início",
  account: "Conta",
  settings: "Configurações",
  appearance: "Aparência",
  colab: "Colaborador",
};

export function getPagePath(href: string) {
  return href
    .split("/")
    .filter(Boolean)
    .map((segment) => ROUTE_LABELS[segment] ?? segment)
    .join(" › ");
}
