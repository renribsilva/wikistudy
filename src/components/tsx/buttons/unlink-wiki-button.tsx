"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import styles from "./buttons.module.css";
import { DisconnectResult } from "@/app/lib/mediawiki/manage-account/classes-types";
import ButtonSpinner from "../snacks/button-spiner";
import PrimaryButton from "./primary/primary-button";

export type DisconnectWikiFeedback = {
  type: "success" | "error";
  message: string;
};

type DisconnectWikiAccountButtonProps = {
  mwUsername?: string | null;
  isLinked: boolean;
  canReactivate?: boolean;
  canSkipLinkRestriction?: boolean;
  isSyncing?: boolean;
  onStartAction?: () => void;
  onFeedbackAction?: (feedback: DisconnectWikiFeedback) => void;
};

type LinkErrorPayload = {
  ok?: false;
  error?: string;
  code?: string;
  retryAfterSeconds?: number;
};

type UnlinkResponse =
  | (Extract<DisconnectResult, { ok: true }> & { message?: string })
  | LinkErrorPayload;

type ReactivateResponse =
  | {
      ok: true;
      role?: string;
      mwUsername?: string;
      message?: string;
    }
  | LinkErrorPayload;

function formatRetryWait(seconds?: number): string | null {
  if (
    typeof seconds !== "number" ||
    !Number.isFinite(seconds) ||
    seconds <= 0
  ) {
    return null;
  }
  if (seconds <= 60) {
    return "1 minuto";
  }
  return `${Math.ceil(seconds / 60)} minutos`;
}

function parseRetryAfterSeconds(
  res: Response,
  payload?: LinkErrorPayload | null,
): number | undefined {
  if (
    typeof payload?.retryAfterSeconds === "number" &&
    Number.isFinite(payload.retryAfterSeconds) &&
    payload.retryAfterSeconds > 0
  ) {
    return payload.retryAfterSeconds;
  }

  const headerValue = res.headers.get("Retry-After")?.trim();
  if (!headerValue) return undefined;

  const asNumber = Number(headerValue);
  if (Number.isFinite(asNumber) && asNumber > 0) {
    return asNumber;
  }

  return undefined;
}

function resolveLinkErrorMessage(params: {
  res: Response;
  payload?: LinkErrorPayload | null;
  fallbackMessage: string;
}): string {
  const { res, payload, fallbackMessage } = params;
  const code = typeof payload?.code === "string" ? payload.code.trim() : "";
  const isRateLimited =
    res.status === 429 ||
    code === "TOO_MANY_ATTEMPTS" ||
    code === "RATE_LIMIT_EXCEEDED";

  if (isRateLimited) {
    const retrySeconds = parseRetryAfterSeconds(res, payload);
    const waitText = formatRetryWait(retrySeconds);
    return waitText
      ? `Limite de tentativas atingido. Aguarde ${waitText} antes de tentar novamente.`
      : "Limite de tentativas atingido. Aguarde alguns instantes antes de tentar novamente.";
  }

  if (typeof payload?.error === "string" && payload.error.trim().length > 0) {
    return payload.error.trim();
  }

  return fallbackMessage;
}

export function DisconnectWikiAccountButton({
  mwUsername,
  isLinked,
  canReactivate = false,
  canSkipLinkRestriction = false,
  isSyncing = false,
  onStartAction,
  onFeedbackAction,
}: DisconnectWikiAccountButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeAction, setActiveAction] = useState<
    "reactivate" | "disconnect" | null
  >(null);
  const [prevIsSyncing, setPrevIsSyncing] = useState(isSyncing);
  const [error, setError] = useState<string | null>(null);

  if (prevIsSyncing !== isSyncing) {
    setPrevIsSyncing(isSyncing);
    if (!isSyncing) {
      setActiveAction(null);
    }
  }

  const normalizedUsername = mwUsername?.trim() || null;
  const effectiveCanReactivate =
    !isLinked && (canReactivate || canSkipLinkRestriction);

  if ((!isLinked && !effectiveCanReactivate) || !normalizedUsername) {
    return null;
  }

  const busy = isPending || activeAction !== null || isSyncing;

  function reportError(message: string) {
    setActiveAction(null);
    if (onFeedbackAction) {
      onFeedbackAction({ type: "error", message });
    } else {
      setError(message);
    }
  }

  function reportSuccess(message: string) {
    if (onFeedbackAction) {
      onFeedbackAction({ type: "success", message });
    } else {
      setActiveAction(null);
    }
  }

  async function handleReactivate() {
    if (busy) return;

    setActiveAction("reactivate");
    setError(null);
    onStartAction?.();

    try {
      const res = await fetch("/api/mediawiki/reactivate-account", {
        method: "POST",
        cache: "no-store",
      });

      const data = (await res
        .json()
        .catch(() => null)) as ReactivateResponse | null;

      if (!res.ok || !data) {
        reportError(
          resolveLinkErrorMessage({
            res,
            payload: data && data.ok === false ? data : null,
            fallbackMessage: "Não foi possível reativar a conta de edição.",
          }),
        );
        return;
      }

      if (data.ok === false) {
        reportError(
          resolveLinkErrorMessage({
            res,
            payload: data,
            fallbackMessage: "Não foi possível reativar a conta de edição.",
          }),
        );
        return;
      }

      reportSuccess(
        typeof data.message === "string" && data.message.trim().length > 0
          ? data.message.trim()
          : "Vínculo com a conta MediaWiki reativado.",
      );

      startTransition(() => {
        router.refresh();
      });
    } catch {
      reportError("Falha de comunicação ao reativar a conta de edição.");
    }
  }

  async function handleDisconnect() {
    if (busy) return;

    setActiveAction("disconnect");
    setError(null);
    onStartAction?.();

    try {
      const res = await fetch("/api/mediawiki/unlink-account", {
        method: "POST",
        cache: "no-store",
      });

      const data = (await res
        .json()
        .catch(() => null)) as UnlinkResponse | null;

      if (!res.ok || !data) {
        reportError(
          resolveLinkErrorMessage({
            res,
            payload: data && data.ok === false ? data : null,
            fallbackMessage: "Não foi possível desvincular a conta de edição.",
          }),
        );
        return;
      }

      if (data.ok === false) {
        reportError(
          resolveLinkErrorMessage({
            res,
            payload: data,
            fallbackMessage: "Não foi possível desvincular a conta de edição.",
          }),
        );
        return;
      }

      reportSuccess(
        typeof data.message === "string" && data.message.trim().length > 0
          ? data.message.trim()
          : "Conta MediaWiki desvinculada.",
      );

      startTransition(() => {
        router.refresh();
      });
    } catch {
      reportError("Falha de comunicação ao desvincular a conta de edição.");
    }
  }

  const isReactivating =
    activeAction === "reactivate" || (isSyncing && !isLinked);
  const isDisconnecting =
    activeAction === "disconnect" || (isSyncing && isLinked);

  return (
    <div className={styles.unlink_wrapper}>
      <div className={styles.mediawiki_button_control_row}>
        {!isLinked && effectiveCanReactivate && (
          <PrimaryButton
            type="button"
            onClick={handleReactivate}
            disabled={busy}
            aria-busy={isReactivating}
            aria-label={`Reativar conta de edição (${normalizedUsername})`}
          >
            {isReactivating && <ButtonSpinner />}
            <span>
              {isReactivating ? "Reativando..." : "Reativar conta de edição"}
            </span>
          </PrimaryButton>
        )}
        {isLinked && (
          <PrimaryButton
            type="button"
            onClick={handleDisconnect}
            disabled={busy}
            aria-busy={isDisconnecting}
            aria-label={`Desvincular conta de edição (${normalizedUsername})`}
          >
            {isDisconnecting && <ButtonSpinner />}
            <span>
              {isDisconnecting
                ? "Desvinculando..."
                : "Desvincular conta de edição"}
            </span>
          </PrimaryButton>
        )}
      </div>

      {!onFeedbackAction && error && (
        <div className={styles.mediawiki_feedback_stack}>
          <p role="alert" className={styles.unlink_error}>
            {error}
          </p>
        </div>
      )}
    </div>
  );
}
