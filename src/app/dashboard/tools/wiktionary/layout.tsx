"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import styles from "./wiktionary.module.css";
import WiktionarySmall from "@/components/svg/brands/wiktionary-small";

type WiktionaryLayoutProps = {
  children: ReactNode;
};

const navigation = [
  { label: "Wikcionário", href: "/dashboard/tools/wiktionary" },
  { label: "Sobre", href: "/dashboard/tools/wiktionary/sobre" },
];

export default function WiktionaryLayout({ children }: WiktionaryLayoutProps) {
  const pathname = usePathname();

  return (
    <div className={styles.layout_container}>
      <header className={styles.layout_header}>
        <nav
          className={styles.layout_header_navigation}
          aria-label="Navegação do Wikcionário"
        >
          <ul className={styles.layout_header_links}>
            <WiktionarySmall width="18px" height="18px" />
            {navigation.map(({ label, href }, index) => {
              const active =
                pathname === href ||
                (href !== "/dashboard/tools/wiktionary" &&
                  pathname.startsWith(`${href}/`));

              return (
                <li key={href}>
                  {index > 0 && (
                    <span
                      className={styles.layout_header_separator}
                      aria-hidden="true"
                    >
                      ·
                    </span>
                  )}

                  <Link
                    href={href}
                    className={styles.layout_header_link}
                    data-active={active}
                    aria-current={active ? "page" : undefined}
                  >
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </header>

      <section className={styles.layout_content}>{children}</section>
    </div>
  );
}
