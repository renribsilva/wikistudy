import "server-only";
import crypto from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { db } from "@/app/lib/databases/wikistudy-database/db";
import {
  emailVerificationTokens,
  users,
} from "@/app/lib/databases/wikistudy-database/schema";
import { decryptEmail } from "./email-crypto";
import { getAppUrl } from "../app-url";
import { sendEmailVerificationEmail } from "../email/send-password-to-email";

/** Validade do link de confirmação (24 horas). */
const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;

/** Intervalo mínimo entre dois envios para o mesmo usuário (60 segundos). */
const EMAIL_VERIFICATION_COOLDOWN_MS = 60 * 1000;

export function hashVerificationToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

// Tipo "plano" (e não uma união discriminada por `ok`): o projeto usa
// `strict: false`, e nesse modo o TypeScript não estreita uniões por boolean.
export type IssueVerificationResult = {
  ok: boolean;
  reason?: "already_verified" | "cooldown" | "not_found";
};

/**
 * Gera um novo token de confirmação para o usuário (substituindo o
 * anterior, se houver) e envia o link para o e-mail cadastrado.
 *
 * @remarks
 * Só o hash do token é gravado. Respeita um intervalo mínimo entre envios
 * para evitar disparos em massa pelo botão de reenvio.
 */
export async function issueEmailVerification(
  userId: string,
): Promise<IssueVerificationResult> {
  const [user] = await db
    .select({
      emailEncrypted: users.emailEncrypted,
      emailVerifiedAt: users.emailVerifiedAt,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!user) return { ok: false, reason: "not_found" };
  if (user.emailVerifiedAt) return { ok: false, reason: "already_verified" };

  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashVerificationToken(rawToken);
  const expiresAt = new Date(Date.now() + VERIFICATION_TTL_MS);

  const issued = await db
    .insert(emailVerificationTokens)
    .values({
      userId,
      tokenHash,
      expiresAt,
      createdAt: new Date(),
    })
    .onConflictDoUpdate({
      target: emailVerificationTokens.userId,
      set: {
        tokenHash,
        expiresAt,
        usedAt: null,
        createdAt: new Date(),
      },
      setWhere: sql`
        ${emailVerificationTokens.createdAt}
        <= now() - (${EMAIL_VERIFICATION_COOLDOWN_MS} * interval '1 millisecond')
      `,
    })
    .returning({ userId: emailVerificationTokens.userId });

  if (issued.length === 0) {
    return { ok: false, reason: "cooldown" };
  }

  const appUrl = getAppUrl();
  const verifyUrl = `${appUrl}/verify-email?token=${rawToken}`;

  await sendEmailVerificationEmail({
    to: decryptEmail(user.emailEncrypted),
    verifyUrl,
  });

  return { ok: true };
}
