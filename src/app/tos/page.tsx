"use client";

import TermsOfService, {
  buildTosItems,
} from "@/components/tsx/routes/legals/tos-policy";
import styles from "./tos.module.css";
import { useSidebar } from "@/providers/sidebar-provider";
import LegalNav from "@/components/tsx/routes/legals/legal-nav";
import Footer from "@/components/tsx/layout/footer/footer";

export default function TosPage() {
  const tosProps = {
    lastUpdated: "24/11/2026",
    maintainerName: "Equipe WikiStudy",
    licenseName: "GNUv3",
    repoUrl: "https://github.com/renribsilva/wikistudy",
    authProviders: "e-mail e senha",
    contactEmail: "ren.rib.silva@gmail.com",
    privacyUrl: "/privacy",
    jurisdiction: "São Paulo/SP",
    officialUrl: "https://wikistudy.vercel.app",
  };

  const navItems = buildTosItems(tosProps);
  const { isMobile, isSemiMobile } = useSidebar();
  const isFullMobile = Boolean(isMobile || isSemiMobile);

  return (
    <div className={styles.tos_wrapper}>
      <div className={styles.tos_page}>
        {!isFullMobile && (
          <aside className={styles.tos_page_nav}>
            <LegalNav items={navItems} />
          </aside>
        )}
        <main className={styles.tos_page_content}>
          <div className={styles.tos_page_contentInner}>
            <TermsOfService {...tosProps} />
          </div>
        </main>
      </div>
      {isFullMobile && <Footer showHome showTheme />}
    </div>
  );
}
