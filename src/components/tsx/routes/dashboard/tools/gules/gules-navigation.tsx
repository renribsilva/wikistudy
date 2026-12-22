"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./gules.module.css";
import Gules from "@/components/svg/brands/gules";

const navigation = [
  { label: "Conjugador Gules", href: "/dashboard/tools/gules" },
  { label: "Sobre", href: "/dashboard/tools/gules/sobre" },
  {
    label: "Estatísticas",
    href: "/dashboard/tools/gules/estatisticas",
  },
  {
    label: "Código-fonte",
    href: "/dashboard/tools/gules/codigo-fonte",
  },
];

export default function GulesLayoutNavigation() {
  const pathname = usePathname();

  return (
    <header className={styles.gules_nav_header}>
      <nav
        className={styles.gules_nav_header_navigation}
        aria-label="Navegação do Gules"
      >
        <ul className={styles.gules_nav_header_links}>
          <Gules width="20px" height="20px" color="none" />

          {navigation.map(({ label, href }, index) => {
            const active =
              pathname === href ||
              (href !== "/dashboard/tools/gules" &&
                pathname.startsWith(`${href}/`));

            return (
              <li key={href}>
                {index > 0 && (
                  <span
                    className={styles.gules_nav_header_separator}
                    aria-hidden="true"
                  >
                    ·
                  </span>
                )}

                <Link
                  href={href}
                  className={styles.gules_nav_header_link}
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
  );
}
