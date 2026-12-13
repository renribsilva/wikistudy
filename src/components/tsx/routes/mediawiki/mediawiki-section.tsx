"use client";

import { useState } from "react";
import { DisconnectWikiAccountButton } from "@/components/tsx/buttons/unlink-wiki-button";
import { CopyAccountId } from "@/components/tsx/snacks/copy-box";
import { CreateWikiAccountButton } from "@/components/tsx/buttons/mediawiki-button";
import { VerifyEmailNotice } from "@/components/tsx/routes/mediawiki/verify-email-notice";
import styles from "./mediawiki.module.css";

interface MediawikiSectionContentProps {
  data: {
    roleMeta: {
      label: string;
      code: string;
      description: string;
    };
    emailVerified: boolean;
    emailFeedback: string | null;
    mwUsername: string | null;
    hasAccount: boolean;
    isLinked: boolean;
    canReactivate: boolean;
    statusDescription: string;
  };
}

export function MediawikiSectionContent({
  data,
}: MediawikiSectionContentProps) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  return (
    <>
      <article className={styles.mediawiki_article}>
        <h2 className={styles.mediawiki_article_title}>Nível de acesso</h2>
        <p className={styles.mediawiki_article_text}>
          <strong>{data.roleMeta.label}:</strong> {data.roleMeta.description}
        </p>
      </article>

      <hr className={styles.mediawiki_divider} />

      <article className={styles.mediawiki_article}>
        <div className={styles.mediawiki_status_row}>
          <h2 className={styles.mediawiki_article_title}>Status da conta</h2>
          <span
            className={`${styles.mediawiki_status_badge} ${
              data.hasAccount
                ? styles.mediawiki_status_active
                : styles.mediawiki_status_inactive
            }`}
          >
            {data.hasAccount ? "Ativa" : "Inativa"}
          </span>
        </div>

        <p className={styles.mediawiki_article_text}>
          {data.statusDescription}
        </p>

        {data.mwUsername && (
          <div className={styles.mediawiki_copy_container}>
            <CopyAccountId value={data.mwUsername} />
          </div>
        )}
      </article>

      <hr className={styles.mediawiki_divider} />

      <article className={styles.mediawiki_article}>
        {data.emailFeedback && (
          <p role="status" className={styles.mediawiki_article_text}>
            {data.emailFeedback}
          </p>
        )}

        {data.emailVerified ? (
          <>
            <div className={styles.mediawiki_status_row}>
              <h2 className={styles.mediawiki_article_title}>
                Acesso e autenticação
              </h2>

              {isAuthenticated && (
                <span
                  className={`${styles.mediawiki_status_badge} ${styles.mediawiki_status_authenticated}`}
                >
                  Autenticado
                </span>
              )}
            </div>

            <p className={styles.mediawiki_article_text}>
              {data.hasAccount
                ? "Autentique sua conta MediaWiki para verificar se está tudo ok para a edição. Essa ação vincula automaticamente a conta WikiStudy na conta MediaWiki."
                : "Crie e autentique sua conta para habilitar a edição de páginas no WikiStudy."}
            </p>

            <div className={styles.mediawiki_actions}>
              <CreateWikiAccountButton
                initialMwUsername={data.hasAccount ? data.mwUsername : null}
                onAuthenticated={() => setIsAuthenticated(true)}
              />
            </div>
          </>
        ) : (
          <VerifyEmailNotice />
        )}
      </article>

      {data.hasAccount && data.mwUsername && (
        <>
          <hr className={styles.mediawiki_divider} />

          <article className={styles.mediawiki_article}>
            <div className={styles.mediawiki_status_row}>
              <h2 className={styles.mediawiki_article_title}>
                Gerenciar vínculo
              </h2>

              <span
                className={`${styles.mediawiki_status_badge} ${
                  data.isLinked
                    ? styles.mediawiki_status_linked
                    : styles.mediawiki_status_unlinked
                }`}
              >
                {data.isLinked ? "Vinculada" : "Desvinculada"}
              </span>
            </div>

            <p className={styles.mediawiki_article_text}>
              Desvincular remove apenas a ligação entre o seu perfil WikiStudy e
              a conta MediaWiki. Isso{" "}
              <strong>não exclui a sua conta no MediaWiki</strong> nem apaga os
              artigos ou edições já publicados na wiki.
            </p>

            <div className={styles.mediawiki_actions}>
              <DisconnectWikiAccountButton
                mwUsername={data.mwUsername}
                isLinked={data.isLinked}
                canReactivate={data.canReactivate}
              />
            </div>
          </article>
        </>
      )}
    </>
  );
}
