import { db } from "@/app/lib/databases/wikistudy-database/db";
import { notifications } from "@/app/lib/databases/wikistudy-database/schema";
import { publishNotificationEvent } from "./notification-event-publisher";

type CreateNotificationInput = {
  userId: string;
  type: string;
  title: string;
  message: string;
  href?: string | null;
};

type CreateNotificationForUsersInput = {
  userIds: string[];
  type: string;
  title: string;
  message: string;
  href?: string | null;
};

/**
 * Publica o evento sem comprometer a persistência da notificação.
 */
async function publishEvents(items: { userId: string; id: string }[]) {
  const results = await Promise.allSettled(
    items.map((item) =>
      publishNotificationEvent({
        userId: item.userId,
        notificationId: item.id,
      }),
    ),
  );

  results.forEach((result, index) => {
    if (result.status === "rejected") {
      console.error(
        "Failed to publish notification event:",
        items[index].id,
        result.reason,
      );
    }
  });
}

/**
 * Cria uma notificação para um usuário.
 */
export async function createNotification(input: CreateNotificationInput) {
  const [notification] = await db
    .insert(notifications)
    .values({
      userId: input.userId,
      type: input.type,
      title: input.title,
      message: input.message,
      href: input.href ?? null,
    })
    .returning();

  await publishEvents([notification]);

  return notification;
}

/**
 * Cria uma notificação para vários usuários.
 */
export async function createNotificationForUsers(
  input: CreateNotificationForUsersInput,
) {
  const userIds = [...new Set(input.userIds)];

  if (userIds.length === 0) {
    return [];
  }

  const createdNotifications = await db
    .insert(notifications)
    .values(
      userIds.map((userId) => ({
        userId,
        type: input.type,
        title: input.title,
        message: input.message,
        href: input.href ?? null,
      })),
    )
    .returning();

  await publishEvents(createdNotifications);

  return createdNotifications;
}
