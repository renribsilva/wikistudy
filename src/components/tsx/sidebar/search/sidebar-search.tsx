"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import styles from "./search.module.css";
import Search from "@/components/svg/sidebar/search";
import ChevronRight from "@/components/svg/sidebar/chevron-right";
import PrimaryInput from "../../inputs/primary/primary-input";
import { useSidebarNav } from "@/providers/sidebar-provider";
import { getPagePath, SEARCH_PAGES } from "../paths/sidebar-paths";

interface SidebarSearchProps {
  onNavigate: () => void;
  userRole?: string | null;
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

    const isAuthenticated = Boolean(userRole);

    return SEARCH_PAGES.filter((page) => {
      const path = getPagePath(page.href) || page.href;
      const isSettingsRoute =
        page.href.includes("/settings") || path.includes("/settings");

      if (!isAuthenticated && isSettingsRoute) {
        return false;
      }

      return true;
    }).filter((page) =>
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
                    {getPagePath(page.href) || "\u00A0"}
                  </span>
                </div>
                {page.hasChildren && (
                  <ChevronRight width="20px" height="20px" />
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
