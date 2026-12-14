"use client";

import { useState } from "react";
import styles from "./mediawiki.module.css";
import { CreateWikiAccountButton } from "../../buttons/mediawiki-button";
import { StatusBadge } from "@/components/tsx/snacks/status-badge"; // ajuste o caminho se necessário

interface WikiAuthCardSectionProps {
  hasAccount: boolean;
  mwUsername: string | null;
}

export function WikiAuthCardSection({
  hasAccount,
  mwUsername,
}: WikiAuthCardSectionProps) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  return (
    <section
      aria-labelledby="wiki-auth-heading"
      className={styles.mediawiki_section}
    >
      <div className={styles.mediawiki_article_header}>
        <span id="wiki-auth-heading" className={styles.mediawiki_info_label}>
          Acesso e autenticação
        </span>

        {isAuthenticated && <StatusBadge text="Autenticado" color="blue" />}
      </div>

      <p className={styles.mediawiki_article_p}>
        {hasAccount
          ? "Autentique sua conta MediaWiki para verificar se está tudo ok para a edição. Essa ação vincula automaticamente a conta WikiStudy na conta MediaWiki."
          : "Crie e autentique sua conta para habilitar a edição de páginas no WikiStudy."}
      </p>

      <div>
        <CreateWikiAccountButton
          initialMwUsername={mwUsername}
          onAuthenticated={() => setIsAuthenticated(true)}
        />
      </div>
    </section>
  );
}
