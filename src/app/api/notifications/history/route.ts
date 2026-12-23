import { and, count, desc, eq, isNull } from "drizzle-orm";

import { verifySession } from "@/app/lib/authorization/dal";
import { db } from "@/app/lib/databases/wikistudy-database/db";
import { notifications } from "@/app/lib/databases/wikistudy-database/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;

export async function GET(request: Request) {
  const { userId } = await verifySession();

  const { searchParams } = new URL(request.url);
  const requestedPage = Number(searchParams.get("page") ?? "1");

  const page =
    Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;

  const offset = (page - 1) * PAGE_SIZE;

  const [items, [{ total }], [{ unreadCount }]] = await Promise.all([
    db
      .select({
        id: notifications.id,
        type: notifications.type,
        title: notifications.title,
        message: notifications.message,
        href: notifications.href,
        readAt: notifications.readAt,
        createdAt: notifications.createdAt,
      })
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt))
      .limit(PAGE_SIZE)
      .offset(offset),

    db
      .select({ total: count() })
      .from(notifications)
      .where(eq(notifications.userId, userId)),

    db
      .select({ unreadCount: count() })
      .from(notifications)
      .where(
        and(eq(notifications.userId, userId), isNull(notifications.readAt)),
      ),
  ]);

  const totalPages = Math.ceil(total / PAGE_SIZE);

  return Response.json(
    {
      notifications: items,
      unreadCount,
      pagination: {
        page,
        pageSize: PAGE_SIZE,
        total,
        totalPages,
      },
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}
