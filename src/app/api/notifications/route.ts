import { desc, eq } from "drizzle-orm";

import { verifySession } from "@/app/lib/authorization/dal";
import { db } from "@/app/lib/databases/wikistudy-database/db";
import { notifications } from "@/app/lib/databases/wikistudy-database/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NOTIFICATIONS_LIMIT = 50;

export async function GET() {
  const { userId } = await verifySession();

  const items = await db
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
    .limit(NOTIFICATIONS_LIMIT);

  return Response.json(
    { notifications: items },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}
