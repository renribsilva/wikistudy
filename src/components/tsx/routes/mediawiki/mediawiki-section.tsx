"use client";

import { useEffect, useState } from "react";
import { DisconnectWikiAccountButton } from "@/components/tsx/buttons/unlink-wiki-button";
import { CopyAccountId } from "@/components/tsx/snacks/copy-box";
import { CreateWikiAccountButton } from "@/components/tsx/buttons/mediawiki-button";
import { VerifyEmailNotice } from "@/components/tsx/routes/mediawiki/verify-email-notice";
import { StatusBadge } from "@/components/tsx/snacks/status-badge";
import styles from "./mediawiki.module.css";
import { DeleteMediaWikiAccountCard } from "./delete-mw-account";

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
  hasPassword: boolean;
  onDeleteMediaWikiAccount: (input: {
    confirmation: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  canSkipEmailVerification: boolean;
  canSkipLinkRestriction: boolean;
}

/**
 * Tempo máximo de espera pelo estado novo do servidor depois de uma operação
 * que deu certo. Passado esse tempo, a tela para de esperar e avisa, em vez de
 * ficar "sincronizando" para sempre.
 */
const SYNC_TIMEOUT_MS = 10_000;

const SYNC_TIMEOUT_MESSAGE =
  "A operação foi concluída, mas a página não conseguiu atualizar o estado. Recarregue a página para conferir.";

type FeedbackState = {
  type: "success" | "error";
  message: string;
} | null;

export function MediawikiSectionContent({
  data,
  hasPassword,
  onDeleteMediaWikiAccount,
  canSkipEmailVerification,
  canSkipLinkRestriction,
}: MediawikiSectionContentProps) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authFeedback, setAuthFeedback] = useState<FeedbackState>(null);
  const [pendingAuthFeedback, setPendingAuthFeedback] =
    useState<FeedbackState>(null);
  const [awaitingLinkOnAuth, setAwaitingLinkOnAuth] = useState(false);
  const [isEmailFeedbackDismissed, setIsEmailFeedbackDismissed] =
    useState(false);
  const [prevEmailFeedback, setPrevEmailFeedback] = useState(
    data.emailFeedback,
  );
  const [linkFeedback, setLinkFeedback] = useState<FeedbackState>(null);
  const [pendingLinkFeedback, setPendingLinkFeedback] =
    useState<FeedbackState>(null);
  const [isUpdatingLink, setIsUpdatingLink] = useState(false);
  const [prevIsLinked, setPrevIsLinked] = useState(data.isLinked);
  const effectiveCanReactivate =
    !data.isLinked && (data.canReactivate || canSkipLinkRestriction);

  if (data.emailFeedback !== prevEmailFeedback) {
    setPrevEmailFeedback(data.emailFeedback);
    setIsEmailFeedbackDismissed(false);
  }

  // Quando `router.refresh()` traz o novo estado do vínculo, aplica os
  // feedbacks que estavam à espera dele. É um ajuste de estado causado por
  // uma mudança de prop, então é feito durante a renderização (como o do
  // e-mail acima), sem efeito e sem ref.
  if (data.isLinked !== prevIsLinked) {
    setPrevIsLinked(data.isLinked);

    // Se o estado chegou depois do prazo, o aviso de espera esgotada não vale mais.
    if (authFeedback?.message === SYNC_TIMEOUT_MESSAGE) {
      setAuthFeedback(null);
    }
    if (linkFeedback?.message === SYNC_TIMEOUT_MESSAGE) {
      setLinkFeedback(null);
    }

    if (awaitingLinkOnAuth && data.isLinked) {
      setIsAuthenticated(true);
      if (pendingAuthFeedback) {
        setAuthFeedback(pendingAuthFeedback);
        setPendingAuthFeedback(null);
      }
      setAwaitingLinkOnAuth(false);
    }

    if (isUpdatingLink) {
      if (pendingLinkFeedback) {
        setLinkFeedback(pendingLinkFeedback);
        setPendingLinkFeedback(null);
      }
      setIsUpdatingLink(false);
    }
  }

  // Prazo de espera: temporizadores são efeitos legítimos (sistema externo).
  // O `setState` só roda dentro do callback do timer, nunca sincronamente.
  useEffect(() => {
    if (!awaitingLinkOnAuth) return;

    const timer = window.setTimeout(() => {
      setPendingAuthFeedback(null);
      setAwaitingLinkOnAuth(false);
      setAuthFeedback({ type: "error", message: SYNC_TIMEOUT_MESSAGE });
    }, SYNC_TIMEOUT_MS);

    return () => window.clearTimeout(timer);
  }, [awaitingLinkOnAuth]);

  useEffect(() => {
    if (!isUpdatingLink) return;

    const timer = window.setTimeout(() => {
      setPendingLinkFeedback(null);
      setIsUpdatingLink(false);
      setLinkFeedback({ type: "error", message: SYNC_TIMEOUT_MESSAGE });
    }, SYNC_TIMEOUT_MS);

    return () => window.clearTimeout(timer);
  }, [isUpdatingLink]);

  const showAuthState = data.hasAccount && data.isLinked && !awaitingLinkOnAuth;
  const shouldShowAuthFeedback =
    Boolean(authFeedback) && (authFeedback?.type === "error" || showAuthState);

  return (
    <>
      <article className={styles.mediawiki_article}>
        <div className={styles.mediawiki_article_header}>
          <div className={styles.mediawiki_article_title}>
            <h2 className={styles.mediawiki_article_title_h2}>
              Tipo de vínculo
            </h2>
            <StatusBadge text={data.roleMeta.label} color="purple" />
          </div>
          <p className={styles.mediawiki_article_p}>
            {data.roleMeta.description}
          </p>
        </div>
      </article>

      <article className={styles.mediawiki_article}>
        <div className={styles.mediawiki_article_header}>
          <div className={styles.mediawiki_article_title}>
            <h2 className={styles.mediawiki_article_title_h2}>
              Status da conta
            </h2>
            <StatusBadge
              text={data.hasAccount ? "Ativa" : "Inativa"}
              color={data.hasAccount ? "green" : "gray"}
            />
          </div>
          <p className={styles.mediawiki_article_p}>{data.statusDescription}</p>
        </div>
        {data.mwUsername && (
          <>
            <div className={styles.mediawiki_article_body}>
              <CopyAccountId value={data.mwUsername} />
            </div>
            <div className={styles.mediawiki_article_footer_start}>
              Usado para interagir com a MediaWiki.
            </div>
          </>
        )}
      </article>

      <article className={styles.mediawiki_article}>
        {data.emailVerified || canSkipEmailVerification ? (
          <>
            <div className={styles.mediawiki_article_header}>
              <div className={styles.mediawiki_article_title}>
                <h2 className={styles.mediawiki_article_title_h2}>
                  Acesso e autenticação
                </h2>

                {showAuthState && isAuthenticated && (
                  <StatusBadge text="Autenticado" color="blue" />
                )}
              </div>
              <p className={styles.mediawiki_article_p}>
                {data.hasAccount
                  ? "Autentique sua conta MediaWiki para verificar se está tudo ok para a edição. Essa ação vincula automaticamente a conta WikiStudy à conta MediaWiki."
                  : "Crie e autentique sua conta para habilitar a edição de páginas no WikiStudy."}
              </p>
            </div>
            <div className={styles.mediawiki_article_footer_between}>
              {data.emailFeedback && !isEmailFeedbackDismissed ? (
                <p role="status" className={styles.mediawiki_status}>
                  {data.emailFeedback}
                </p>
              ) : shouldShowAuthFeedback && authFeedback ? (
                <p
                  role={authFeedback.type === "error" ? "alert" : "status"}
                  className={
                    authFeedback.type === "error"
                      ? styles.mediawiki_error
                      : styles.mediawiki_status
                  }
                >
                  {authFeedback.message}
                </p>
              ) : (
                <span />
              )}
              <CreateWikiAccountButton
                key={data.mwUsername ?? "no-account"}
                initialMwUsername={data.hasAccount ? data.mwUsername : null}
                isSyncing={awaitingLinkOnAuth}
                onStartAction={() => {
                  setIsEmailFeedbackDismissed(true);
                  setIsAuthenticated(false);
                  setAuthFeedback(null);
                  setPendingAuthFeedback(null);
                  setLinkFeedback(null);
                }}
                onAuthenticated={(message) => {
                  const nextFeedback: FeedbackState = {
                    type: "success",
                    message:
                      message?.trim() ||
                      "Conta MediaWiki autenticada e vinculada.",
                  };
                  setIsEmailFeedbackDismissed(true);
                  setLinkFeedback(null);
                  setPendingLinkFeedback(null);
                  setIsUpdatingLink(false);

                  if (!data.isLinked) {
                    setPendingAuthFeedback(nextFeedback);
                    setAwaitingLinkOnAuth(true);
                    return;
                  }

                  setIsAuthenticated(true);
                  setAuthFeedback(nextFeedback);
                  setAwaitingLinkOnAuth(false);
                }}
                onError={(message) => {
                  setIsEmailFeedbackDismissed(true);
                  setIsAuthenticated(false);
                  setAuthFeedback({
                    type: "error",
                    message,
                  });
                  setPendingAuthFeedback(null);
                  setAwaitingLinkOnAuth(false);
                }}
              />
            </div>
          </>
        ) : (
          <VerifyEmailNotice />
        )}
      </article>

      {data.hasAccount && data.mwUsername && (
        <article className={styles.mediawiki_article}>
          <div className={styles.mediawiki_article_header}>
            <div className={styles.mediawiki_article_title}>
              <h2 className={styles.mediawiki_article_title_h2}>
                Gerenciar vínculo
              </h2>
              {!isUpdatingLink && (
                <StatusBadge
                  text={data.isLinked ? "Vinculada" : "Desvinculada"}
                  color={data.isLinked ? "green" : "gray"}
                />
              )}
            </div>

            <p className={styles.mediawiki_article_p}>
              {data.isLinked ? (
                <>
                  Desvincular remove apenas a ligação entre o seu perfil
                  WikiStudy e a conta MediaWiki. Isso{" "}
                  <strong>não exclui a sua conta no MediaWiki</strong> nem apaga
                  os artigos ou edições já publicados na plataforma.
                </>
              ) : (
                <>
                  Ao reativar a vinculação, a conexão entre o seu perfil
                  WikiStudy e a conta MediaWiki é restabelecida, permitindo
                  retomar a criação e a edição de conteúdos sem perder seu
                  histórico anterior.
                </>
              )}
            </p>
          </div>

          <div className={styles.mediawiki_article_footer_between}>
            {linkFeedback ? (
              <p
                role={linkFeedback.type === "error" ? "alert" : "status"}
                className={
                  linkFeedback.type === "error"
                    ? styles.mediawiki_error
                    : styles.mediawiki_status
                }
              >
                {linkFeedback.message}
              </p>
            ) : (
              <span />
            )}
            <DisconnectWikiAccountButton
              mwUsername={data.mwUsername}
              isLinked={data.isLinked}
              canReactivate={effectiveCanReactivate}
              canSkipLinkRestriction={canSkipLinkRestriction}
              isSyncing={isUpdatingLink}
              onStartAction={() => {
                setIsUpdatingLink(true);
                setLinkFeedback(null);
                setPendingLinkFeedback(null);
                setIsAuthenticated(false);
                setAuthFeedback(null);
                setPendingAuthFeedback(null);
                setAwaitingLinkOnAuth(false);
              }}
              onFeedbackAction={(feedback) => {
                if (feedback.type === "error") {
                  setLinkFeedback(feedback);
                  setPendingLinkFeedback(null);
                  setIsUpdatingLink(false);
                  return;
                }

                setPendingLinkFeedback(feedback);
              }}
            />
          </div>
        </article>
      )}
      {data.hasAccount && data.mwUsername && (
        <DeleteMediaWikiAccountCard
          hasPassword={hasPassword}
          onDelete={onDeleteMediaWikiAccount}
        />
      )}
    </>
  );
}
