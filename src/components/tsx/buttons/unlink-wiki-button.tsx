"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import styles from "./buttons.module.css";
import { DisconnectResult } from "@/app/lib/mediawiki/manage-account/classes-types";

type DisconnectWikiAccountButtonProps = {
  mwUsername: string;
};

type UnlinkResponse =
  | (Extract<DisconnectResult, { ok: true }> & { message?: string })
  | {
      ok: false;
      error: string;
    };

export function DisconnectWikiAccountButton({
  mwUsername,
}: DisconnectWikiAccountButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isDisconnecting, setIsDisconnecting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const busy = isPending || isDisconnecting;

  async function handleDisconnect() {
    if (busy) return;

    setIsDisconnecting(true);
    setError(null);
    setStatusMessage(null);

    try {
      const res = await fetch("/api/mediawiki/unlink-account", {
        method: "POST",
        cache: "no-store",
      });

      const data = (await res
        .json()
        .catch(() => null)) as UnlinkResponse | null;

      if (!res.ok || !data) {
        setError("Não foi possível desvincular a conta MediaWiki.");
        return;
      }

      if (data.ok === false) {
        setError(
          typeof data.error === "string" && data.error.trim().length > 0
            ? data.error.trim()
            : "Não foi possível desvincular a conta MediaWiki.",
        );
        return;
      }

      setStatusMessage(
        typeof data.message === "string" && data.message.trim().length > 0
          ? data.message.trim()
          : "Conta MediaWiki desvinculada com sucesso.",
      );

      startTransition(() => {
        router.refresh();
      });
    } catch {
      setError("Falha de comunicação ao desvincular a conta MediaWiki.");
    } finally {
      setIsDisconnecting(false);
    }
  }

  return (
    <div className={styles.unlink_wrapper}>
      <button
        type="button"
        onClick={handleDisconnect}
        disabled={busy}
        aria-busy={busy}
        className={styles.unlink_btn}
      >
        {busy
          ? "Desvinculando..."
          : `Desvincular conta MediaWiki (${mwUsername})`}
      </button>

      {statusMessage && (
        <p role="status" className={styles.colab_button_status_success}>
          {statusMessage}
        </p>
      )}
      {error && (
        <p role="alert" className={styles.unlink_error}>
          {error}
        </p>
      )}
    </div>
  );
}
