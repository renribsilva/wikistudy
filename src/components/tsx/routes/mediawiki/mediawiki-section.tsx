"use client";

import { useState } from "react";
import { DisconnectWikiAccountButton } from "@/components/tsx/buttons/unlink-wiki-button";
import { CopyAccountId } from "@/components/tsx/snacks/copy-box";
import { CreateWikiAccountButton } from "@/components/tsx/buttons/mediawiki-button";
import { VerifyEmailNotice } from "@/components/tsx/routes/mediawiki/verify-email-notice";
import { StatusBadge } from "@/components/tsx/snacks/status-badge";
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
        <div className={styles.mediawiki_status_row}>
          <h2 className={styles.mediawiki_article_title}>Tipo de vínculo</h2>
          <StatusBadge text={data.roleMeta.label} color="purple" />
        </div>

        <p className={styles.mediawiki_article_text}>
          {data.roleMeta.description}
        </p>
      </article>

      <article className={styles.mediawiki_article}>
        <div className={styles.mediawiki_status_row}>
          <h2 className={styles.mediawiki_article_title}>Status da conta</h2>
          <StatusBadge
            text={data.hasAccount ? "Ativa" : "Inativa"}
            color={data.hasAccount ? "green" : "gray"}
          />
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
                <StatusBadge text="Autenticado" color="blue" />
              )}
            </div>

            <p className={styles.mediawiki_article_text}>
              {data.hasAccount
                ? "Autentique sua conta MediaWiki para verificar se está tudo ok para a edição. Essa ação vincula automaticamente a conta WikiStudy à conta MediaWiki."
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
        <article className={styles.mediawiki_article}>
          <div className={styles.mediawiki_status_row}>
            <h2 className={styles.mediawiki_article_title}>
              Gerenciar vínculo
            </h2>

            <StatusBadge
              text={data.isLinked ? "Vinculada" : "Desvinculada"}
              color={data.isLinked ? "green" : "gray"}
            />
          </div>

          <p className={styles.mediawiki_article_text}>
            Desvincular remove apenas a ligação entre o seu perfil WikiStudy e a
            conta MediaWiki. Isso{" "}
            <strong>não exclui a sua conta no MediaWiki</strong> nem apaga os
            artigos ou edições já publicados na plataforma.
          </p>

          <div className={styles.mediawiki_actions}>
            <DisconnectWikiAccountButton
              mwUsername={data.mwUsername}
              isLinked={data.isLinked}
              canReactivate={data.canReactivate}
            />
          </div>
        </article>
      )}
    </>
  );
}
