"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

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
  pagination: Pagination;
}

export default function NotificationsPage() {
  const router = useRouter();

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(false);

  const loadNotifications = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoading(true);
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

        setNotifications(data.notifications);
        setPagination(data.pagination);
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") {
          return;
        }

        setError(true);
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

    loadNotifications(controller.signal);

    return () => controller.abort();
  }, [loadNotifications]);

  async function handleNotificationClick(notification: Notification) {
    if (notification.readAt === null) {
      try {
        const response = await fetch(
          `/api/notifications/${notification.id}/read`,
          { method: "PATCH" },
        );

        if (response.ok) {
          await loadNotifications();
        }
      } catch {
        // A navegação não deve depender da atualização da notificação.
      }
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

        {pagination && (
          <span className={styles.total}>{pagination.total} notificações</span>
        )}
      </header>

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
                <span>{unreadNotifications.length}</span>
              </header>

              <div className={styles.list}>
                {unreadNotifications.map((notification) => (
                  <button
                    key={notification.id}
                    type="button"
                    className={`${styles.item} ${styles.item_unread}`}
                    onClick={() => handleNotificationClick(notification)}
                  >
                    <span className={styles.indicator} />

                    <div className={styles.content}>
                      <strong>{notification.title}</strong>
                      <p>{notification.message}</p>

                      <time dateTime={notification.createdAt}>
                        {formatDate(notification.createdAt)}
                      </time>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {readNotifications.length > 0 && (
            <section className={styles.section}>
              <header className={styles.section_header}>
                <h2>Lidas</h2>
                <span>{readNotifications.length}</span>
              </header>

              <div className={styles.list}>
                {readNotifications.map((notification) => (
                  <button
                    key={notification.id}
                    type="button"
                    className={styles.item}
                    onClick={() => handleNotificationClick(notification)}
                  >
                    <span className={styles.indicator} />

                    <div className={styles.content}>
                      <strong>{notification.title}</strong>
                      <p>{notification.message}</p>

                      <time dateTime={notification.createdAt}>
                        {formatDate(notification.createdAt)}
                      </time>
                    </div>
                  </button>
                ))}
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
                disabled={page <= 1}
                onClick={() => setPage((current) => current - 1)}
              >
                Anterior
              </button>

              <span>
                Página {pagination.page} de {pagination.totalPages}
              </span>

              <button
                type="button"
                disabled={page >= pagination.totalPages}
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
