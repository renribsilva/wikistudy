"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

import Notification from "@/components/svg/sidebar/notification";
import { useNotifications } from "@/providers/notification-provider";

import styles from "./buttons.module.css";

const DROPDOWN_LIMIT = 5;
const BADGE_LIMIT = 20;

export default function NotificationButton() {
  const router = useRouter();

  const { notifications, unreadCount, isLoading, error, refreshNotifications } =
    useNotifications();

  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const unreadLabel =
    unreadCount > BADGE_LIMIT ? `${BADGE_LIMIT}+` : String(unreadCount);

  const unreadNotifications = notifications
    .filter((notification) => notification.readAt === null)
    .slice(0, DROPDOWN_LIMIT);

  useEffect(() => {
    if (!isOpen) return;

    function handlePointerDown(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  function handleToggle() {
    const nextState = !isOpen;

    setIsOpen(nextState);

    if (nextState) {
      refreshNotifications().catch(() => {});
    }
  }

  async function handleNotificationClick(
    notification: (typeof notifications)[number],
  ) {
    try {
      const response = await fetch(
        `/api/notifications/${notification.id}/read`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ read: true }),
        },
      );

      if (response.ok) {
        await refreshNotifications();
      }
    } catch {
      // A navegação não deve depender da atualização da notificação.
    }

    if (notification.href) {
      setIsOpen(false);
      router.push(notification.href);
    }
  }

  function formatDate(date: string) {
    return new Date(date).toLocaleString("pt-BR", {
      dateStyle: "short",
      timeStyle: "short",
    });
  }

  return (
    <div className={styles.notification_root} ref={rootRef}>
      <button
        type="button"
        className={styles.notification_button}
        aria-label={
          unreadCount > 0
            ? `Notificações: ${unreadLabel} não lidas`
            : "Notificações"
        }
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        onClick={handleToggle}
      >
        <Notification width="24px" height="24px" />

        {unreadCount > 0 && (
          <span className={styles.notification_badge}>{unreadLabel}</span>
        )}
      </button>

      {isOpen && (
        <>
          <button
            type="button"
            className={styles.notification_backdrop}
            aria-label="Fechar notificações"
            onClick={() => setIsOpen(false)}
          />

          <section
            className={styles.notification_dropdown}
            role="dialog"
            aria-label="Notificações"
          >
            <header className={styles.notification_header}>
              <h2>Notificações</h2>

              {unreadCount > 0 && <span>{unreadLabel} não lidas</span>}
            </header>

            <div className={styles.notification_list}>
              {isLoading ? (
                <p className={styles.notification_feedback}>
                  Carregando notificações...
                </p>
              ) : error ? (
                <div className={styles.notification_feedback}>
                  <p>Não foi possível carregar as notificações.</p>

                  <button
                    type="button"
                    onClick={() => refreshNotifications().catch(() => {})}
                  >
                    Tentar novamente
                  </button>
                </div>
              ) : unreadNotifications.length === 0 ? (
                <p className={styles.notification_feedback}>
                  Você não tem notificações não lidas.
                </p>
              ) : (
                unreadNotifications.map((notification) => {
                  const content = (
                    <>
                      <span
                        className={`${styles.notification_indicator} ${styles.notification_unread}`}
                      />

                      <div className={styles.notification_content}>
                        <strong>{notification.title}</strong>

                        <p>{notification.message}</p>

                        <time dateTime={notification.createdAt}>
                          {formatDate(notification.createdAt)}
                        </time>
                      </div>
                    </>
                  );

                  return (
                    <button
                      key={notification.id}
                      type="button"
                      className={`${styles.notification_item} ${styles.notification_item_unread}`}
                      onClick={() => handleNotificationClick(notification)}
                    >
                      {content}
                    </button>
                  );
                })
              )}
            </div>

            <footer className={styles.notification_footer}>
              <Link
                href="/dashboard/notifications"
                onClick={() => setIsOpen(false)}
              >
                Ver histórico
              </Link>
            </footer>
          </section>
        </>
      )}
    </div>
  );
}
