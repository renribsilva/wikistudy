"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type {
  FlowResult,
  FlowSuccess,
} from "@/app/lib/mediawiki/classes-types";
import styles from "./buttons.module.css";

type CreateAccountResponse = FlowResult["body"];

interface CreateWikiAccountButtonProps {
  initialMwUsername?: string | null;
  storedMwUsername?: string | null;
  canReactivate?: boolean;
}

type StepPhase =
  | "idle"
  | "connecting"
  | "processing_account"
  | "syncing_session";

type ReactivateResponse =
  | {
      ok: true;
      role: string;
      mwUsername?: string;
      message?: string;
    }
  | {
      ok: false;
      error: string;
    };

const PHASE_MESSAGES: Record<Exclude<StepPhase, "idle">, string> = {
  connecting: "Conectando ao MediaWiki...",
  processing_account: "Autenticando credenciais na WikiStudy...",
  syncing_session: "Atualizando permissões na WikiStudy...",
};

function formatActiveOkMessage(
  username: string | null,
  code?: FlowSuccess["code"],
): string {
  if (!username) return "Conta ativa";

  if (code === "ACCOUNT_RECOVERED") {
    return `Conta recuperada e ativa: ${username}`;
  }

  if (code === "ACCOUNT_ALREADY_LINKED") {
    return `Conta vinculada e ativa: ${username}`;
  }

  if (code === "ACCOUNT_CREATED") {
    return `Conta criada e ativa: ${username}`;
  }

  return `Conta ativa: ${username}`;
}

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

export function CreateWikiAccountButton({
  initialMwUsername = null,
  storedMwUsername = null,
  canReactivate = false,
}: CreateWikiAccountButtonProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [phase, setPhase] = useState<StepPhase>("idle");
  const [mwUsername, setMwUsername] = useState<string | null>(
    initialMwUsername,
  );
  const [lastSuccessCode, setLastSuccessCode] = useState<
    FlowSuccess["code"] | null
  >(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(
    initialMwUsername ? formatActiveOkMessage(initialMwUsername) : null,
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const phaseTimersRef = useRef<number[]>([]);

  function clearPhaseTimers() {
    for (const id of phaseTimersRef.current) {
      window.clearTimeout(id);
    }

    phaseTimersRef.current = [];
  }

  useEffect(() => {
    return () => clearPhaseTimers();
  }, []);

  useEffect(() => {
    if (loading) return;

    if (initialMwUsername) {
      setMwUsername(initialMwUsername);
      setStatusMessage((prev) =>
        prev && lastSuccessCode
          ? prev
          : formatActiveOkMessage(
              initialMwUsername,
              lastSuccessCode ?? undefined,
            ),
      );
    } else if (!lastSuccessCode) {
      setMwUsername(null);
      setStatusMessage(null);
    }
  }, [initialMwUsername, loading, lastSuccessCode]);

  function resolveFriendlyError(
    status: number,
    rawError?: unknown,
    code?: unknown,
  ): string {
    switch (code) {
      case "ORIGIN_NOT_ALLOWED":
        return "A origem da solicitação não foi autorizada. Atualize a página e tente novamente.";

      case "UNAUTHENTICATED":
        return "Sua sessão expirou. Entre novamente.";

      case "TOO_MANY_ATTEMPTS":
        return "Você realizou muitas tentativas. Aguarde um pouco antes de tentar novamente.";

      case "ACCOUNT_CREATION_IN_PROGRESS":
      case "CREATION_IN_PROGRESS":
        return "Já existe uma operação de criação de conta em andamento. Aguarde sua conclusão.";

      case "DISTRIBUTED_LOCK_LOST":
        return "A operação perdeu a autorização para continuar. Tente novamente.";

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

  function startProgressMessages() {
    clearPhaseTimers();
    setPhase("connecting");
    setStatusMessage(PHASE_MESSAGES.connecting);

    const t1 = window.setTimeout(() => {
      setPhase("processing_account");
      setStatusMessage(PHASE_MESSAGES.processing_account);
    }, 3500);

    const t2 = window.setTimeout(() => {
      setPhase("syncing_session");
      setStatusMessage(PHASE_MESSAGES.syncing_session);
    }, 9000);

    phaseTimersRef.current = [t1, t2];
  }

  async function handleReactivate() {
    if (loading) return;

    setLoading(true);
    setErrorMessage(null);
    setLastSuccessCode(null);
    setStatusMessage("Reativando acesso de colaborador...");

    try {
      const res = await fetch("/api/mediawiki/reactivate-account", {
        method: "POST",
        cache: "no-store",
      });

      const data = (await res
        .json()
        .catch(() => null)) as ReactivateResponse | null;

      if (!res.ok || !data) {
        setStatusMessage(null);
        setErrorMessage(resolveFriendlyError(res.status));
        return;
      }

      if (data.ok === false) {
        setStatusMessage(null);
        setErrorMessage(resolveFriendlyError(res.status, data.error));
        return;
      }

      const nextUsername =
        typeof data.mwUsername === "string" && data.mwUsername.trim()
          ? data.mwUsername.trim()
          : storedMwUsername;

      if (nextUsername) {
        setMwUsername(nextUsername);
      }

      setStatusMessage(formatActiveOkMessage(nextUsername));
      router.refresh();
    } catch {
      setStatusMessage(null);
      setErrorMessage(
        "Falha de rede ao conectar com o servidor. Verifique sua conexão e tente novamente.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateAccount() {
    if (loading) return;

    setLoading(true);
    setErrorMessage(null);
    setLastSuccessCode(null);
    startProgressMessages();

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
        setStatusMessage(
          mwUsername
            ? formatActiveOkMessage(mwUsername, lastSuccessCode ?? undefined)
            : null,
        );
        setErrorMessage(
          `Resposta inesperada do servidor (HTTP ${res.status}). Tente novamente.`,
        );
        return;
      }

      if (!payload || !res.ok) {
        clearPhaseTimers();
        setPhase("idle");
        setStatusMessage(
          mwUsername
            ? formatActiveOkMessage(mwUsername, lastSuccessCode ?? undefined)
            : null,
        );
        setErrorMessage(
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
        setStatusMessage(
          mwUsername
            ? formatActiveOkMessage(mwUsername, lastSuccessCode ?? undefined)
            : null,
        );
        setErrorMessage(
          resolveFriendlyError(res.status, payload.error, payload.code),
        );
        return;
      }

      const resolvedUsername = payload.username.trim() || mwUsername;

      setPhase("syncing_session");
      setStatusMessage(PHASE_MESSAGES.syncing_session);

      if (resolvedUsername) {
        setMwUsername(resolvedUsername);
      }

      setLastSuccessCode(payload.code);
      setStatusMessage(formatActiveOkMessage(resolvedUsername, payload.code));

      router.refresh();
    } catch {
      clearPhaseTimers();
      setPhase("idle");
      setStatusMessage(
        mwUsername
          ? formatActiveOkMessage(mwUsername, lastSuccessCode ?? undefined)
          : null,
      );
      setErrorMessage(
        "Falha de rede ao conectar com o servidor. Verifique sua conexão e tente novamente.",
      );
    } finally {
      clearPhaseTimers();
      setPhase("idle");
      setLoading(false);
    }
  }

  const buttonLabel = loading
    ? canReactivate
      ? "Reativando..."
      : phase === "connecting"
        ? "Conectando à wiki..."
        : phase === "processing_account"
          ? "Verificando conta..."
          : "Sincronizando..."
    : canReactivate
      ? storedMwUsername
        ? `Reativar conta (${storedMwUsername})`
        : "Reativar conta"
      : mwUsername
        ? "Verificar conta na MediaWiki"
        : "Criar conta na MediaWiki";

  return (
    <div className={styles.colab_button_wrapper}>
      <button
        type="button"
        onClick={canReactivate ? handleReactivate : handleCreateAccount}
        disabled={loading}
        aria-busy={loading}
        className={`${styles.colab_button_button} ${styles.submit_anim_button}`}
      >
        {loading && (
          <span className={styles.button_spinner} aria-hidden="true" />
        )}

        <span>{buttonLabel}</span>
      </button>

      {statusMessage && (
        <p role="status" className={styles.colab_button_status_success}>
          {statusMessage}
        </p>
      )}

      {errorMessage && (
        <p role="alert" className={styles.colab_button_status_error}>
          {errorMessage}
        </p>
      )}
    </div>
  );
}
