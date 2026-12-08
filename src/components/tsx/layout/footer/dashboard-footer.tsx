"use client";

import styles from "./footer.module.css";
import { useSidebar } from "@/providers/sidebar-provider";
import Footer from "@/components/tsx/layout/footer/footer";

export function DashboardFooter() {
  const { isReady, isExpanded, isMobile } = useSidebar();

  // No desktop (> 900px), expandido = 270px; recolhido (semi) = 68px.
  // No semimobile (720px–900px), expandido = 270px; padrão = 68px.
  // No mobile (< 720px), recolhido por padrão = 0px.
  const footerStateClass = !isReady
    ? styles.footer_desktop_default
    : isMobile
      ? styles.footer_mobile
      : isExpanded
        ? styles.footer_expanded
        : styles.footer_semi;

  return (
    <Footer className={`${styles.dashboard_footer} ${footerStateClass}`} />
  );
}
