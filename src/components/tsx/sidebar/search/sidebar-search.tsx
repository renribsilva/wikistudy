"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import styles from "./search.module.css";
import Search from "@/components/svg/sidebar/search";
import ChevronRight from "@/components/svg/sidebar/chevron-right";
import PrimaryInput from "../../inputs/primary/primary-input";
import { useSidebarNav } from "@/providers/sidebar-provider";

interface SidebarSearchProps {
  onNavigate: () => void;
  userRole?: string | null;
}

interface SearchPage {
  name: string;
  href: string;
  hasChildren?: boolean;
}

const SEARCH_PAGES: SearchPage[] = [
  { name: "Início", href: "/dashboard" },
  { name: "Conta", href: "/dashboard/account", hasChildren: true },
  { name: "Configurações", href: "/dashboard/account/settings" },
  { name: "Aparência", href: "/dashboard/account/appearance" },
  { name: "Colaborador", href: "/dashboard/account/colab" },
];

const ROUTE_LABELS: Record<string, string> = {
  account: "Conta",
  settings: "Configurações",
  appearance: "Aparência",
  colab: "Colaborador",
};

function getPagePath(href: string) {
  return href
    .split("/")
    .filter(Boolean)
    .filter((segment) => segment !== "dashboard")
    .map((segment) => ROUTE_LABELS[segment] ?? segment)
    .join(" › ");
}

function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .trim();
}

export default function SidebarSearch({
  onNavigate,
  userRole,
}: SidebarSearchProps) {
  const [query, setQuery] = useState("");
  const { currentView, push, reset } = useSidebarNav();
  const filteredPages = useMemo(() => {
    const normalizedQuery = normalizeText(query);

    if (!normalizedQuery) return [];

    const canBecomeCollaborator =
      userRole != null && userRole !== "colab" && userRole !== "admin";

    return SEARCH_PAGES.filter(
      (page) =>
        page.href !== "/dashboard/account/colab" || canBecomeCollaborator,
    ).filter((page) =>
      normalizeText(`${page.name} ${getPagePath(page.href)}`).includes(
        normalizedQuery,
      ),
    );
  }, [query, userRole]);

  const showDropdown = query.trim() !== "";

  return (
    <div className={styles.search_container}>
      <div className={styles.search_input_wrapper}>
        <Search width="17px" height="17px" />
        <PrimaryInput
          id="sidebar-search"
          type="search"
          className={styles.search_input}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Pesquisar páginas..."
          autoComplete="off"
          aria-label="Pesquisar páginas"
          aria-expanded={showDropdown}
          aria-controls="sidebar-search-results"
        />
      </div>
      {showDropdown && (
        <div id="sidebar-search-results" className={styles.search_dropdown}>
          {filteredPages.length > 0 ? (
            filteredPages.map((page) => (
              <Link
                key={page.href}
                href={page.href}
                onClick={() => {
                  setQuery("");
                  if (page.href === "/dashboard") {
                    reset();
                  } else if (currentView.name !== "profile") {
                    push({ name: "profile" });
                  }
                  onNavigate();
                }}
                className={styles.search_result}
              >
                <div className={styles.search_result_info}>
                  <span className={styles.search_result_name}>{page.name}</span>

                  <span className={styles.search_result_path}>
                    {getPagePath(page.href)}
                  </span>
                </div>

                {page.hasChildren && (
                  <ChevronRight width="16px" height="16px" />
                )}
              </Link>
            ))
          ) : (
            <p className={styles.search_empty}>Nenhuma página encontrada.</p>
          )}
        </div>
      )}
    </div>
  );
}
