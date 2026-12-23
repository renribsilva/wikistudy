import "server-only";
import { SignJWT } from "jose";
import { verifySession } from "@/app/lib/authorization/dal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const { userId } = await verifySession();

  const secret = process.env.EVENT_TOKEN_SECRET?.trim();

  if (!secret || secret.length < 32) {
    throw new Error(
      "EVENT_TOKEN_SECRET deve estar configurada e ter pelo menos 32 caracteres.",
    );
  }

  const token = await new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuer("wikistudy")
    .setAudience("notificationservice")
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(new TextEncoder().encode(secret));

  return Response.json(
    { token },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}
