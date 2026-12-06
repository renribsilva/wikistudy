"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import styles from "./buttons.module.css";
import { DisconnectResult } from "@/app/lib/mediawiki/manage-account/classes-types";
import PrimaryButton from "./primary-button";

type DisconnectWikiAccountButtonProps = {
  mwUsername?: string | null;
  isLinked: boolean;
  canReactivate?: boolean;
};

type UnlinkResponse =
  | (Extract<DisconnectResult, { ok: true }> & { message?: string })
  | {
      ok: false;
      error: string;
    };

type ReactivateResponse =
  | {
      ok: true;
      role?: string;
      mwUsername?: string;
      message?: string;
    }
  | {
      ok: false;
      error?: string;
    };

export function DisconnectWikiAccountButton({
  mwUsername,
  isLinked,
  canReactivate = false,
}: DisconnectWikiAccountButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeAction, setActiveAction] = useState<
    "reactivate" | "disconnect" | null
  >(null);
  const [error, setError] = useState<string | null>(null);

  const normalizedUsername = mwUsername?.trim() || null;

  if ((!isLinked && !canReactivate) || !normalizedUsername) {
    return null;
  }

  const busy = isPending || activeAction !== null;

  async function handleReactivate() {
    if (busy) return;

    setActiveAction("reactivate");
    setError(null);

    try {
      const res = await fetch("/api/mediawiki/reactivate-account", {
        method: "POST",
        cache: "no-store",
      });

      const data = (await res
        .json()
        .catch(() => null)) as ReactivateResponse | null;

      if (!res.ok || !data) {
        setError("Não foi possível reativar a conta de edição.");
        return;
      }

      if (data.ok === false) {
        setError(
          typeof data.error === "string" && data.error.trim().length > 0
            ? data.error.trim()
            : "Não foi possível reativar a conta de edição.",
        );
        return;
      }

      startTransition(() => {
        router.refresh();
      });
    } catch {
      setError("Falha de comunicação ao reativar a conta de edição.");
    } finally {
      setActiveAction(null);
    }
  }

  async function handleDisconnect() {
    if (busy) return;

    setActiveAction("disconnect");
    setError(null);

    try {
      const res = await fetch("/api/mediawiki/unlink-account", {
        method: "POST",
        cache: "no-store",
      });

      const data = (await res
        .json()
        .catch(() => null)) as UnlinkResponse | null;

      if (!res.ok || !data) {
        setError("Não foi possível desvincular a conta de edição.");
        return;
      }

      if (data.ok === false) {
        setError(
          typeof data.error === "string" && data.error.trim().length > 0
            ? data.error.trim()
            : "Não foi possível desvincular a conta de edição.",
        );
        return;
      }

      startTransition(() => {
        router.refresh();
      });
    } catch {
      setError("Falha de comunicação ao desvincular a conta de edição.");
    } finally {
      setActiveAction(null);
    }
  }

  const isReactivating = activeAction === "reactivate";
  const isDisconnecting = activeAction === "disconnect";

  return (
    <div className={styles.unlink_wrapper}>
      <div className={styles.colab_button_control_row}>
        {canReactivate && (
          <PrimaryButton
            type="button"
            onClick={handleReactivate}
            disabled={busy}
            aria-busy={isReactivating}
            aria-label={`Reativar conta de edição (${normalizedUsername})`}
            className={styles.reactivate_btn}
          >
            {isReactivating && (
              <span className={styles.button_spinner} aria-hidden="true" />
            )}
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
            className={styles.activate_btn}
          >
            {isDisconnecting && (
              <span className={styles.button_spinner} aria-hidden="true" />
            )}
            <span>
              {isDisconnecting
                ? "Desvinculando..."
                : "Desvincular conta de edição"}
            </span>
          </PrimaryButton>
        )}
      </div>

      {error && (
        <div className={styles.colab_feedback_stack}>
          <p role="alert" className={styles.unlink_error}>
            {error}
          </p>
        </div>
      )}
    </div>
  );
}
