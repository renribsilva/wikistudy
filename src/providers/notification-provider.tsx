"use client";

import { createContext, use, useCallback, useEffect, useState } from "react";

import { notifications as notificationsTable } from "@/app/lib/databases/wikistudy-database/schema";
import { useUser } from "@/providers/user-provider";

type NotificationItem = Omit<
  Pick<
    typeof notificationsTable.$inferSelect,
    "id" | "type" | "title" | "message" | "href" | "readAt" | "createdAt"
  >,
  "readAt" | "createdAt"
> & {
  readAt: string | null;
  createdAt: string;
};

interface NotificationContextType {
  notifications: NotificationItem[];
  unreadCount: number;
  isLoading: boolean;
  error: string | null;
  refreshNotifications: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextType | null>(null);

export function NotificationProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user } = useUser();

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshNotifications = useCallback(async () => {
    try {
      setError(null);

      const response = await fetch("/api/notifications", {
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Failed to load notifications");
      }

      const result = (await response.json()) as {
        notifications: NotificationItem[];
      };

      setNotifications(result.notifications);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to load notifications";

      setError(message);
      throw error;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user?.id) {
      return;
    }

    refreshNotifications().catch(() => {});
  }, [user?.id, refreshNotifications]);

  useEffect(() => {
    if (!user?.id) {
      return;
    }

    let eventSource: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let active = true;
    let connecting = false;

    const listenerController = new AbortController();

    function handleRealtimeEvent(event: Event) {
      try {
        const payload = JSON.parse((event as MessageEvent).data) as {
          event: string;
          data: Record<string, unknown>;
        };

        if (payload.event === "notification.created") {
          refreshNotifications().catch(() => {});
        }
      } catch (error) {
        console.error("Invalid realtime event:", error);
      }
    }

    function scheduleReconnect() {
      if (!active || reconnectTimer !== null) {
        return;
      }

      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        connect();
      }, 3000);
    }

    async function connect() {
      if (!active || connecting) {
        return;
      }

      connecting = true;

      try {
        const response = await fetch("/api/notifications/event-token", {
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error("Failed to obtain notification event token");
        }

        const { token } = (await response.json()) as {
          token: string;
        };

        if (!active) {
          return;
        }

        const serviceUrl = process.env.NEXT_PUBLIC_REALTIME_SERVICE_URL;

        if (!serviceUrl) {
          throw new Error("Realtime service URL is missing");
        }

        const url = new URL(`${serviceUrl.replace(/\/+$/, "")}/v1/events`);

        url.searchParams.set("token", token);

        const source = new EventSource(url.toString());

        eventSource = source;

        source.addEventListener("realtime", handleRealtimeEvent, {
          signal: listenerController.signal,
        });

        source.onerror = () => {
          if (eventSource !== source) {
            return;
          }

          source.close();
          eventSource = null;

          scheduleReconnect();
        };
      } catch (error) {
        if (active) {
          console.error("Notification connection failed:", error);
          scheduleReconnect();
        }
      } finally {
        connecting = false;
      }
    }

    connect();

    return () => {
      active = false;

      if (reconnectTimer !== null) {
        clearTimeout(reconnectTimer);
      }

      listenerController.abort();

      if (eventSource) {
        eventSource.onerror = null;
        eventSource.close();
        eventSource = null;
      }
    };
  }, [user?.id, refreshNotifications]);

  const currentNotifications = user?.id ? notifications : [];

  const unreadCount = currentNotifications.filter(
    (notification) => notification.readAt === null,
  ).length;

  return (
    <NotificationContext
      value={{
        notifications: currentNotifications,
        unreadCount,
        isLoading: user?.id ? isLoading : false,
        error,
        refreshNotifications,
      }}
    >
      {children}
    </NotificationContext>
  );
}

export function useNotifications() {
  const context = use(NotificationContext);

  if (!context) {
    throw new Error(
      "useNotifications must be used within NotificationProvider",
    );
  }

  return context;
}
