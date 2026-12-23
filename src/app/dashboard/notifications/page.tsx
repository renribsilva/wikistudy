"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { useNotifications } from "@/providers/notification-provider";

import styles from "./notifications.module.css";

interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  href: string | null;
  readAt: string | null;
  createdAt: string;
}

interface Pagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

interface HistoryResponse {
  notifications: Notification[];
  unreadCount: number;
  pagination: Pagination;
}

export default function NotificationsPage() {
  const router = useRouter();
  const {
    notifications: latestNotifications,
    isLoading: isLoadingLatest,
    refreshNotifications,
  } = useNotifications();

  // Muda quando o provider recebe uma notificação nova em tempo real.
  const latestId = isLoadingLatest
    ? undefined
    : (latestNotifications[0]?.id ?? null);
  const previousLatestIdRef = useRef(latestId);

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isPending, setIsPending] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadNotifications = useCallback(
    async ({
      signal,
      silent = false,
    }: { signal?: AbortSignal; silent?: boolean } = {}) => {
      // Recargas após uma ação são silenciosas, para a lista não piscar.
      if (!silent) setIsLoading(true);
      setError(false);

      try {
        const response = await fetch(
          `/api/notifications/history?page=${page}`,
          {
            cache: "no-store",
            signal,
          },
        );

        if (!response.ok) {
          throw new Error("Não foi possível carregar as notificações.");
        }

        const data: HistoryResponse = await response.json();

        // A página atual pode deixar de existir após uma exclusão.
        const lastPage = Math.max(data.pagination.totalPages, 1);

        if (page > lastPage) {
          setPage(lastPage);
          return;
        }

        setNotifications(data.notifications);
        setUnreadCount(data.unreadCount);
        setPagination(data.pagination);
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") {
          return;
        }

        // Uma falha em segundo plano mantém a lista atual na tela.
        if (!silent) setError(true);
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
        }
      }
    },
    [page],
  );

  useEffect(() => {
    const controller = new AbortController();

    loadNotifications({ signal: controller.signal });

    return () => controller.abort();
  }, [loadNotifications]);

  useEffect(() => {
    const previous = previousLatestIdRef.current;
    previousLatestIdRef.current = latestId;

    // Ignora a primeira carga do provider.
    if (previous === undefined || previous === latestId) return;

    loadNotifications({ silent: true });
  }, [latestId, loadNotifications]);

  async function runAction(url: string, init: RequestInit) {
    setIsPending(true);
    setActionError(null);
    setConfirmDeleteId(null);

    try {
      const response = await fetch(url, init);

      if (!response.ok) {
        throw new Error("Falha na ação");
      }

      // Atualiza o histórico e o contador do sino.
      await Promise.all([
        loadNotifications({ silent: true }),
        refreshNotifications().catch(() => {}),
      ]);
    } catch {
      setActionError("Não foi possível concluir a ação. Tente novamente.");
    } finally {
      setIsPending(false);
    }
  }

  function setRead(id: string, read: boolean) {
    return runAction(`/api/notifications/${id}/read`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ read }),
    });
  }

  function markAllAsRead() {
    return runAction("/api/notifications/read-all", { method: "PATCH" });
  }

  function deleteNotification(id: string) {
    return runAction(`/api/notifications/${id}`, { method: "DELETE" });
  }

  async function handleNotificationClick(notification: Notification) {
    if (notification.readAt === null) {
      // A navegação não depende do resultado: runAction trata os erros.
      await setRead(notification.id, true);
    }

    if (notification.href) {
      router.push(notification.href);
    }
  }

  function formatDate(date: string) {
    return new Date(date).toLocaleString("pt-BR", {
      dateStyle: "short",
      timeStyle: "short",
    });
  }

  function renderItem(notification: Notification) {
    const isUnread = notification.readAt === null;
    const isConfirming = confirmDeleteId === notification.id;

    return (
      <div
        key={notification.id}
        className={`${styles.item} ${isUnread ? styles.item_unread : ""}`}
      >
        <button
          type="button"
          className={styles.item_main}
          disabled={isPending}
          onClick={() => handleNotificationClick(notification)}
        >
          <span className={styles.indicator} />

          <span className={styles.content}>
            <strong>{notification.title}</strong>
            <span className={styles.message}>{notification.message}</span>

            <time dateTime={notification.createdAt}>
              {formatDate(notification.createdAt)}
            </time>
          </span>
        </button>

        <div className={styles.actions}>
          <button
            type="button"
            className={styles.action_button}
            disabled={isPending}
            onClick={() => setRead(notification.id, isUnread)}
          >
            {isUnread ? "Marcar como lida" : "Marcar como não lida"}
          </button>

          <button
            type="button"
            className={`${styles.action_button} ${styles.delete_button}`}
            disabled={isPending}
            onClick={() =>
              isConfirming
                ? deleteNotification(notification.id)
                : setConfirmDeleteId(notification.id)
            }
            onBlur={() => setConfirmDeleteId(null)}
          >
            {isConfirming ? "Confirmar exclusão" : "Excluir"}
          </button>
        </div>
      </div>
    );
  }

  const unreadNotifications = notifications.filter(
    (notification) => notification.readAt === null,
  );

  const readNotifications = notifications.filter(
    (notification) => notification.readAt !== null,
  );

  return (
    <main className={styles.page}>
      <header className={styles.page_header}>
        <div>
          <h1>Notificações</h1>
          <p>Consulte suas notificações recentes e anteriores.</p>
        </div>

        <div className={styles.header_actions}>
          {pagination && (
            <span className={styles.total}>
              {pagination.total} notificações
            </span>
          )}

          {unreadCount > 0 && (
            <button
              type="button"
              className={styles.action_button}
              disabled={isPending}
              onClick={markAllAsRead}
            >
              Marcar todas como lidas
            </button>
          )}
        </div>
      </header>

      {actionError && (
        <p role="alert" className={styles.action_error}>
          {actionError}
        </p>
      )}

      {isLoading ? (
        <p className={styles.feedback}>Carregando notificações...</p>
      ) : error ? (
        <div className={styles.feedback}>
          <p>Não foi possível carregar o histórico.</p>

          <button
            type="button"
            className={styles.retry_button}
            onClick={() => loadNotifications()}
          >
            Tentar novamente
          </button>
        </div>
      ) : notifications.length === 0 ? (
        <div className={styles.empty_state}>
          <h2>Nenhuma notificação</h2>
          <p>Quando você receber notificações, elas aparecerão aqui.</p>
        </div>
      ) : (
        <div className={styles.history}>
          {unreadNotifications.length > 0 && (
            <section className={styles.section}>
              <header className={styles.section_header}>
                <h2>Não lidas</h2>
              </header>

              <div className={styles.list}>
                {unreadNotifications.map(renderItem)}
              </div>
            </section>
          )}

          {readNotifications.length > 0 && (
            <section className={styles.section}>
              <header className={styles.section_header}>
                <h2>Lidas</h2>
              </header>

              <div className={styles.list}>
                {readNotifications.map(renderItem)}
              </div>
            </section>
          )}

          {pagination && pagination.totalPages > 1 && (
            <nav
              className={styles.pagination}
              aria-label="Paginação do histórico"
            >
              <button
                type="button"
                disabled={isPending || page <= 1}
                onClick={() => setPage((current) => current - 1)}
              >
                Anterior
              </button>

              <span>
                Página {pagination.page} de {pagination.totalPages}
              </span>

              <button
                type="button"
                disabled={isPending || page >= pagination.totalPages}
                onClick={() => setPage((current) => current + 1)}
              >
                Próxima
              </button>
            </nav>
          )}
        </div>
      )}
    </main>
  );
}
