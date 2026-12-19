"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import type { FlowResult } from "@/app/lib/mediawiki/classes-types";
import styles from "./buttons.module.css";
import ButtonSpinner from "../snacks/button-spiner";
import PrimaryButton from "./primary/primary-button";

type CreateAccountResponse = FlowResult["body"];

interface CreateWikiAccountButtonProps {
  initialMwUsername?: string | null;
  isSyncing?: boolean;
  onStartAction?: () => void;
  onAuthenticated?: (message?: string) => void;
  onError?: (message: string) => void;
  className?: string;
}

type StepPhase =
  "idle" | "connecting" | "processing_account" | "syncing_session";

function isCreateAccountResponse(
  value: unknown,
): value is CreateAccountResponse {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  const data = value as Record<string, unknown>;

  if (data.ok === false) {
    return (
      typeof data.error === "string" &&
      (data.code === undefined || typeof data.code === "string")
    );
  }

  if (data.ok === true) {
    return (
      typeof data.code === "string" &&
      [
        "ACCOUNT_CREATED",
        "ACCOUNT_ALREADY_LINKED",
        "ACCOUNT_RECOVERED",
      ].includes(data.code) &&
      typeof data.message === "string" &&
      typeof data.username === "string" &&
      typeof data.role === "string" &&
      typeof data.alreadyExists === "boolean" &&
      typeof data.recovered === "boolean" &&
      typeof data.authenticated === "boolean"
    );
  }

  return false;
}

function resolveFriendlyError(
  status: number,
  rawError?: unknown,
  code?: unknown,
): string {
  switch (code) {
    case "ORIGIN_NOT_ALLOWED":
      return "A origem da solicitação não foi autorizada. Atualize a página e tente novamente.";

    case "EMAIL_NOT_VERIFIED":
      return "Confirme seu e-mail antes de obter permissão para criar e editar conteúdos no WikiStudy.";

    case "UNAUTHENTICATED":
      return "Sua sessão expirou. Entre novamente.";

    case "TOO_MANY_ATTEMPTS":
      return "Você realizou muitas tentativas. Aguarde um pouco antes de tentar novamente.";

    case "DAILY_ACCOUNT_LIMIT":
      // A mensagem do servidor informa o limite e quando tentar de novo.
      return typeof rawError === "string" && rawError.length > 0
        ? rawError
        : "Você atingiu o limite diário de contas MediaWiki. Tente novamente amanhã.";

    case "ACCOUNT_CREATION_IN_PROGRESS":
    case "CREATION_IN_PROGRESS":
      return "Já existe uma operação de criação de conta em andamento. Aguarde sua conclusão.";

    case "ACCOUNT_OPERATION_INTERRUPTED":
    case "DISTRIBUTED_LOCK_LOST":
      return "A operação foi interrompida. Tente novamente.";

    case "ACCOUNT_CREATION_FAILED":
    case "ACCOUNT_VERIFICATION_FAILED":
    case "POST_CREATION_VERIFICATION_FAILED":
    case "ACCOUNT_DETAILS_MISSING":
    case "ACCOUNT_USER_ID_LOOKUP_FAILED":
    case "ACCOUNT_USER_ID_NOT_FOUND":
    case "ACCOUNT_USER_ID_MISMATCH":
    case "ACCOUNT_PERSIST_FAILED":
    case "BUREAUCRAT_LOGIN_FAILED":
    case "SYSOP_GROUP_CHECK_FAILED":
    case "SYSOP_GROUP_GRANT_FAILED":
    case "SYSOP_GROUP_CONFIRMATION_FAILED":
    case "INVALID_PENDING_STATUS":
    case "PENDING_RESET_FAILED":
    case "PENDING_PREPARE_FAILED":
    case "INVALID_PENDING_USERNAME":
    case "PENDING_PASSWORD_DECRYPT_FAILED":
      return "Não foi possível concluir a operação de criação ou vinculação da conta. Tente novamente mais tarde.";

    case "INTERNAL_SERVER_ERROR":
      return "Ocorreu um erro interno na WikiStudy. Tente novamente mais tarde.";
  }

  if (status === 401) {
    return "Sua sessão expirou. Entre novamente.";
  }

  if (status === 403) {
    return "Você não tem permissão para realizar esta operação.";
  }

  if (status === 429) {
    return "Você realizou muitas tentativas. Aguarde um pouco antes de tentar novamente.";
  }

  if (status === 504) {
    return "O servidor demorou demais para responder. Tente novamente em instantes.";
  }

  if (status === 502) {
    return "Falha de comunicação com o servidor do MediaWiki. Tente novamente.";
  }

  if (typeof rawError === "string" && rawError.trim().length > 0) {
    return rawError.trim();
  }

  return "Não foi possível concluir a operação na WikiStudy.";
}

function getButtonLabel(params: {
  loading: boolean;
  mwUsername: string | null;
  phase: StepPhase;
}): string {
  const { loading, mwUsername, phase } = params;

  if (loading) {
    if (phase === "connecting") return "Conectando à MediaWiki...";
    if (phase === "processing_account") return "Autenticando conta...";
    return "Sincronizando...";
  }

  return mwUsername
    ? "Autenticar conta na MediaWiki"
    : "Criar conta na MediaWiki";
}

export function CreateWikiAccountButton({
  initialMwUsername = null,
  isSyncing = false,
  onStartAction,
  onAuthenticated,
  className,
  onError,
}: CreateWikiAccountButtonProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [phase, setPhase] = useState<StepPhase>("idle");
  const [mwUsername, setMwUsername] = useState<string | null>(
    initialMwUsername,
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const phaseTimersRef = useRef<number[]>([]);
  const [previousInitialMwUsername, setPreviousInitialMwUsername] =
    useState(initialMwUsername);
  const [prevIsSyncing, setPrevIsSyncing] = useState(isSyncing);

  if (initialMwUsername !== previousInitialMwUsername) {
    setPreviousInitialMwUsername(initialMwUsername);
    setMwUsername(initialMwUsername ?? null);
  }

  if (prevIsSyncing !== isSyncing) {
    setPrevIsSyncing(isSyncing);
    if (!isSyncing && !loading) {
      setPhase("idle");
    }
  }

  function reportError(message: string) {
    if (onError) {
      onError(message);
    } else {
      setErrorMessage(message);
    }
  }

  function clearPhaseTimers() {
    for (const id of phaseTimersRef.current) {
      window.clearTimeout(id);
    }

    phaseTimersRef.current = [];
  }

  useEffect(() => {
    return () => clearPhaseTimers();
  }, []);

  function startProgressPhases() {
    clearPhaseTimers();
    setPhase("connecting");

    const t1 = window.setTimeout(() => {
      setPhase("processing_account");
    }, 3500);

    const t2 = window.setTimeout(() => {
      setPhase("syncing_session");
    }, 9000);

    phaseTimersRef.current = [t1, t2];
  }

  async function handleCreateAccount() {
    if (loading || isSyncing) return;

    setLoading(true);
    setErrorMessage(null);
    onStartAction?.();
    startProgressPhases();

    let shouldHoldSync = false;

    try {
      const res = await fetch("/api/mediawiki/create-account", {
        method: "POST",
        cache: "no-store",
      });

      const rawText = await res.text();
      let payload: CreateAccountResponse | null = null;

      try {
        const parsed: unknown = JSON.parse(rawText);

        if (isCreateAccountResponse(parsed)) {
          payload = parsed;
        }
      } catch {
        clearPhaseTimers();
        setPhase("idle");
        reportError(
          `Resposta inesperada do servidor (HTTP ${res.status}). Tente novamente.`,
        );
        return;
      }

      if (!payload || !res.ok) {
        clearPhaseTimers();
        setPhase("idle");
        reportError(
          resolveFriendlyError(
            res.status,
            payload?.ok === false ? payload.error : undefined,
            payload?.code,
          ),
        );
        return;
      }

      if (payload.ok === false) {
        clearPhaseTimers();
        setPhase("idle");
        reportError(
          resolveFriendlyError(res.status, payload.error, payload.code),
        );
        return;
      }

      const resolvedUsername = payload.username.trim() || mwUsername;

      clearPhaseTimers();
      setPhase("syncing_session");

      if (resolvedUsername) {
        setMwUsername(resolvedUsername);
      }

      if (payload.authenticated) {
        shouldHoldSync = true;
        onAuthenticated?.(payload.message);
      }

      router.refresh();
    } catch {
      clearPhaseTimers();
      setPhase("idle");
      reportError(
        "Falha de rede ao conectar com o servidor. Verifique sua conexão e tente novamente.",
      );
    } finally {
      clearPhaseTimers();
      setLoading(false);
      if (!shouldHoldSync) {
        setPhase("idle");
      }
    }
  }

  const isBusy = loading || isSyncing;
  const effectivePhase: StepPhase = isSyncing ? "syncing_session" : phase;

  const buttonLabel = getButtonLabel({
    loading: isBusy,
    mwUsername,
    phase: effectivePhase,
  });

  return (
    <div className={clsx(styles.mediawiki_button_wrapper, className)}>
      <div className={styles.mediawiki_button_control_row}>
        <PrimaryButton
          type="button"
          onClick={handleCreateAccount}
          disabled={isBusy}
          aria-busy={isBusy}
        >
          {isBusy && <ButtonSpinner />}

          <span>{buttonLabel}</span>
        </PrimaryButton>
      </div>

      {!onError && errorMessage && (
        <div className={styles.mediawiki_feedback_stack}>
          <p role="alert" className={styles.mediawiki_button_status_error}>
            {errorMessage}
          </p>
        </div>
      )}
    </div>
  );
}
