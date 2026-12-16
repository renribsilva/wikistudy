"use server";

import crypto from "crypto";
import * as z from "zod";
import bcrypt from "bcryptjs";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/app/lib/database/db";
import { passwordResetTokens, users } from "@/app/lib/database/schema";
import { createSession } from "@/app/lib/session/session-cryto";
import {
  createEmailBlindIndex,
  decryptEmail,
  encryptEmail,
} from "./email-crypto";
import { FormState, LoginFormSchema, SignupFormSchema } from "./definitions";
import { sendPasswordResetEmail } from "../email/send-password-to-email";
import { issueEmailVerification } from "./email-verification";
import {
  checkRateLimit,
  formatRetryAfter,
  resetRateLimit,
} from "../rate-limit/rate-limit";
import { getClientIp } from "../rate-limit/client-ip";
import { getSafeCallbackUrl } from "./safe-redirect";

/** Limites do login por janela de 15 minutos. */
const LOGIN_WINDOW_SECONDS = 15 * 60;
const LOGIN_MAX_PER_IP = 20;
const LOGIN_MAX_PER_EMAIL = 5;

/** Limites de cadastro e "esqueci a senha" por janela de 1 hora. */
const SIGNUP_WINDOW_SECONDS = 60 * 60;
const SIGNUP_MAX_PER_IP = 5;
const SIGNUP_MAX_PER_EMAIL = 3;
const FORGOT_WINDOW_SECONDS = 60 * 60;
const FORGOT_MAX_PER_IP = 5;
const FORGOT_MAX_PER_EMAIL = 3;

const ForgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email({ error: "Por favor, insira um e-mail válido." })),
});

const ResetPasswordSchema = z
  .object({
    token: z.string().trim().min(1, { error: "Token inválido ou ausente." }),
    password: z
      .string()
      .min(8, { error: "Deve ter pelo menos 8 caracteres." })
      .max(72, { error: "Deve ter no máximo 72 caracteres." })
      // O bcrypt ignora tudo após 72 bytes; acentos e emojis ocupam mais de 1.
      .refine((value) => new TextEncoder().encode(value).length <= 72, {
        error: "Senha longa demais: reduza o tamanho ou o número de acentos e símbolos.",
      })
      .regex(/[a-zA-Z]/, { error: "Deve conter pelo menos uma letra." })
      .regex(/[0-9]/, { error: "Deve conter pelo menos um número." })
      .regex(/[^a-zA-Z0-9]/, {
        error: "Deve conter pelo menos um caractere especial.",
      }),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "As senhas não coincidem.",
    path: ["confirmPassword"],
  });

/**
 * Hash bcrypt (custo 10) de uma senha descartável. O login o compara quando o
 * e-mail não existe, para gastar o mesmo tempo de quando existe e não revelar,
 * pela demora da resposta, quais e-mails têm conta.
 */
const DUMMY_PASSWORD_HASH =
  "$2b$10$eOVCz595ZFgkx5MednvNHeC5f6NXsdb9.KaCyFg1M0HPuIhhcnci6";

function hashResetToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

/**
 * Server Action responsável pelo cadastro de novos usuários.
 *
 * Valida os campos do formulário, gera o blind index e a cifra do e-mail,
 * gera o hash da senha, insere o usuário no banco de dados via Drizzle,
 * inicia a sessão e redireciona para `/dashboard`.
 *
 * @param _state - Estado anterior do formulário gerenciado por
 * `useActionState`.
 * @param formData - Dados enviados pelo formulário de cadastro
 * (`name`, `email`, `password`).
 * @returns Objeto `FormState` com erros de campo ou mensagem
 * geral em caso de falha; em caso de sucesso, encerra o fluxo
 * redirecionando para `/dashboard`.
 */
export async function signup(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  // 1. Valida os campos recebidos do formulário com o schema do Zod
  const validatedFields = SignupFormSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!validatedFields.success) {
    return {
      errors: z.flattenError(validatedFields.error).fieldErrors,
    };
  }

  // 1.1 Limite de tentativas (antes de bcrypt, banco e e-mail)
  const signupIp = await getClientIp();
  const [signupIpLimit, signupEmailLimit] = await Promise.all([
    checkRateLimit({
      action: "signup",
      scope: "ip",
      identifier: signupIp,
      max: SIGNUP_MAX_PER_IP,
      windowSeconds: SIGNUP_WINDOW_SECONDS,
    }),
    checkRateLimit({
      action: "signup",
      scope: "email",
      identifier: validatedFields.data.email,
      max: SIGNUP_MAX_PER_EMAIL,
      windowSeconds: SIGNUP_WINDOW_SECONDS,
    }),
  ]);

  if (!signupIpLimit.allowed || !signupEmailLimit.allowed) {
    const wait = Math.max(
      signupIpLimit.allowed ? 0 : signupIpLimit.retryAfterSeconds,
      signupEmailLimit.allowed ? 0 : signupEmailLimit.retryAfterSeconds,
    );
    return {
      message: `Muitas tentativas de cadastro. Tente novamente em ${formatRetryAfter(wait)}.`,
    };
  }

  // 2. Normaliza os dados, prepara blind index + cifra do e-mail
  // e gera o hash da senha
  const name = validatedFields.data.name.trim();
  const email = validatedFields.data.email;
  const emailBlindIndex = createEmailBlindIndex(email);
  const emailEncrypted = encryptEmail(email);
  const password = validatedFields.data.password;
  const hashedPassword = await bcrypt.hash(password, 10);

  let user: { id: string; sessionVersion: number } | undefined;

  // 3. Insere o usuário na tabela `users` tratando violação de
  // unicidade (código Postgres 23505)
  try {
    const data = await db
      .insert(users)
      .values({
        name,
        emailBlindIndex,
        emailEncrypted,
        password: hashedPassword,
      })
      .returning({ id: users.id, sessionVersion: users.sessionVersion });

    user = data[0];
  } catch (error: unknown) {
    const pgError = error as { code?: string; cause?: { code?: string } };
    const code = pgError.code ?? pgError.cause?.code;

    if (code === "23505") {
      return {
        errors: {
          email: ["Este e-mail já está cadastrado."],
        },
      };
    }

    return {
      message: "Ocorreu um erro ao criar sua conta.",
    };
  }

  if (!user) {
    return {
      message: "Ocorreu um erro ao criar sua conta.",
    };
  }

  // 4. Envia o e-mail de confirmação. Uma falha aqui não impede o
  // cadastro: o usuário pode pedir um novo link na página de colaborador.
  try {
    await issueEmailVerification(user.id);
  } catch (err) {
    console.error("[signup] Falha ao enviar e-mail de confirmação:", err);
  }

  // 5. Cria a sessão do usuário recém-cadastrado (ID UUIDv7)
  await createSession(user.id, user.sessionVersion);

  // 6. Redireciona para a área autenticada (chamado fora do
  // try/catch pois lança erro interno do Next.js)
  redirect("/dashboard");
}

/**
 * Server Action responsável pela autenticação (login) de usuários existentes.
 *
 * Valida e-mail e senha, busca o usuário pelo `emailBlindIndex`, compara o hash
 * da senha com `bcryptjs`, cria a sessão e redireciona para `/dashboard`.
 *
 * @param _state - Estado anterior do formulário gerenciado por
 * `useActionState`.
 * @param formData - Dados enviados pelo formulário de login
 * (`email`, `password`).
 * @returns Objeto `FormState` com erros de campo ou mensagem genérica
 * em caso de falha; em caso de sucesso, encerra o fluxo redirecionando para
 * `/dashboard`.
 */
export async function login(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  // 1. Valida os campos recebidos do formulário com o schema do Zod
  const validatedFields = LoginFormSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!validatedFields.success) {
    return {
      errors: z.flattenError(validatedFields.error).fieldErrors,
    };
  }

  const email = validatedFields.data.email;
  const emailBlindIndex = createEmailBlindIndex(email);
  const password = validatedFields.data.password;
  // Destino pós-login: só caminhos internos sob /dashboard (ver safe-redirect)
  const callbackUrl = getSafeCallbackUrl(formData.get("callbackUrl"));

  // 1.1 Limite de tentativas, antes de consultar o banco ou rodar o bcrypt.
  // Vale para qualquer e-mail digitado, exista ele ou não, para a resposta
  // não revelar quais e-mails têm conta. As duas contagens sempre rodam.
  const ip = await getClientIp();
  const [ipLimit, emailLimit] = await Promise.all([
    checkRateLimit({
      action: "login",
      scope: "ip",
      identifier: ip,
      max: LOGIN_MAX_PER_IP,
      windowSeconds: LOGIN_WINDOW_SECONDS,
    }),
    checkRateLimit({
      action: "login",
      scope: "email",
      identifier: email,
      max: LOGIN_MAX_PER_EMAIL,
      windowSeconds: LOGIN_WINDOW_SECONDS,
    }),
  ]);

  if (!ipLimit.allowed || !emailLimit.allowed) {
    const wait = Math.max(
      ipLimit.allowed ? 0 : ipLimit.retryAfterSeconds,
      emailLimit.allowed ? 0 : emailLimit.retryAfterSeconds,
    );
    return {
      message: `Muitas tentativas de entrada. Tente novamente em ${formatRetryAfter(wait)}.`,
    };
  }

  try {
    // 2. Busca o usuário pelo blind index do e-mail normalizado
    const data = await db
      .select({
        id: users.id,
        password: users.password,
        sessionVersion: users.sessionVersion,
      })
      .from(users)
      .where(eq(users.emailBlindIndex, emailBlindIndex));

    const user = data[0];
    if (!user) {
      await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
      return {
        message: "E-mail ou senha inválidos.",
      };
    }

    if (!user.password) {
      return {
        message:
          'E-mail ou senha inválidos. Se você criou a conta com o Google, entre com o Google ou use "Esqueci a senha" para definir uma senha.',
      };
    }

    // 3. Compara a senha informada com o hash armazenado no banco
    const passwordMatch = await bcrypt.compare(password, user.password);
    if (!passwordMatch) {
      return {
        message: "E-mail ou senha inválidos.",
      };
    }

    // 3.1 Login correto: zera o contador deste e-mail (o do IP continua),
    // para quem entra em vários dispositivos não se bloquear sozinho.
    await resetRateLimit({
      action: "login",
      scope: "email",
      identifier: email,
    });

    // 4. Cria a sessão do usuário autenticado (ID UUIDv7)
    await createSession(user.id, user.sessionVersion);
  } catch {
    return {
      message: "Ocorreu um erro ao tentar entrar.",
    };
  }

  // 5. Redireciona para o destino original (ou /dashboard) após o login
  redirect(callbackUrl);
}

/**
 * Server Action responsável por iniciar o fluxo de recuperação de senha.
 *
 * Busca o usuário por `emailBlindIndex`, gera um token aleatório de uso único,
 * persiste o hash SHA-256 em `passwordResetTokens` com validade de 30 minutos
 * e monta o link de redefinição para `/settings/reset-password`. Retorna sempre
 * uma resposta neutra para não expor se o e-mail existe na base.
 *
 * @param _state - Estado anterior do formulário gerenciado por
 * `useActionState`.
 * @param formData - Dados enviados pelo formulário
 * (`email`).
 * @returns Objeto `FormState` com erros de campo ou mensagem neutra
 * de confirmação.
 */
export async function requestPasswordReset(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const validatedFields = ForgotPasswordSchema.safeParse({
    email: formData.get("email"),
  });

  if (!validatedFields.success) {
    return {
      errors: z.flattenError(validatedFields.error).fieldErrors,
    };
  }

  const neutralMessage =
    "Enviamos um e-mail com o link para redefinir a senha.";

  // Limite aplicado igual exista ou não a conta, para não revelar nada.
  const forgotIp = await getClientIp();
  const [forgotIpLimit, forgotEmailLimit] = await Promise.all([
    checkRateLimit({
      action: "forgot",
      scope: "ip",
      identifier: forgotIp,
      max: FORGOT_MAX_PER_IP,
      windowSeconds: FORGOT_WINDOW_SECONDS,
    }),
    checkRateLimit({
      action: "forgot",
      scope: "email",
      identifier: validatedFields.data.email,
      max: FORGOT_MAX_PER_EMAIL,
      windowSeconds: FORGOT_WINDOW_SECONDS,
    }),
  ]);

  if (!forgotIpLimit.allowed || !forgotEmailLimit.allowed) {
    const wait = Math.max(
      forgotIpLimit.allowed ? 0 : forgotIpLimit.retryAfterSeconds,
      forgotEmailLimit.allowed ? 0 : forgotEmailLimit.retryAfterSeconds,
    );
    return {
      message: `Muitas solicitações. Tente novamente em ${formatRetryAfter(wait)}.`,
    };
  }

  try {
    const emailBlindIndex = createEmailBlindIndex(validatedFields.data.email);
    const data = await db
      .select({
        id: users.id,
        emailEncrypted: users.emailEncrypted,
      })
      .from(users)
      .where(eq(users.emailBlindIndex, emailBlindIndex));

    const user = data[0];
    if (user) {
      const rawToken = crypto.randomBytes(32).toString("hex");
      const tokenHash = hashResetToken(rawToken);
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

      // Um token por usuário: grava ou substitui de forma atômica, para que
      // duas solicitações simultâneas não criem linhas duplicadas.
      await db
        .insert(passwordResetTokens)
        .values({
          userId: user.id,
          tokenHash,
          expiresAt,
          createdAt: new Date(),
        })
        .onConflictDoUpdate({
          target: passwordResetTokens.userId,
          set: {
            tokenHash,
            expiresAt,
            usedAt: null,
            createdAt: new Date(),
          },
        });

      const recipientEmail = decryptEmail(user.emailEncrypted);
      const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
      const resetUrl = `${appUrl}/login/reset-password?token=${rawToken}`;

      await sendPasswordResetEmail({
        to: recipientEmail,
        resetUrl,
      });
    }
    return { message: neutralMessage };
  } catch {
    return {
      message: "Ocorreu um erro ao processar a solicitação.",
    };
  }
}

/**
 * Server Action responsável por concluir a redefinição de senha.
 *
 * Valida o token e a nova senha, verifica se o token não foi usado
 * (`usedAt` nulo) e ainda não expirou (`expiresAt > now`),
 * atualiza o hash `password` em `users`, marca o token como usado
 * e redireciona para `/login`.
 *
 * @param _state - Estado anterior do formulário gerenciado por
 * `useActionState`.
 * @param formData - Dados enviados pelo formulário (`token`,
 * `password`, `confirmPassword`).
 * @returns Objeto `FormState` com erros de campo ou mensagem de erro;
 * redireciona em caso de sucesso.
 */
export async function resetPassword(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const validatedFields = ResetPasswordSchema.safeParse({
    token: formData.get("token"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!validatedFields.success) {
    return {
      errors: z.flattenError(validatedFields.error).fieldErrors,
    };
  }

  const tokenHash = hashResetToken(validatedFields.data.token);
  const now = new Date();

  try {
    // Consulta barata antes do bcrypt, para não gastar CPU com links inválidos.
    const [resetToken] = await db
      .select({ userId: passwordResetTokens.userId })
      .from(passwordResetTokens)
      .where(
        and(
          eq(passwordResetTokens.tokenHash, tokenHash),
          isNull(passwordResetTokens.usedAt),
          gt(passwordResetTokens.expiresAt, now),
        ),
      )
      .limit(1);

    if (!resetToken) {
      return {
        message: "Link de redefinição inválido ou expirado.",
      };
    }

    const hashedPassword = await bcrypt.hash(validatedFields.data.password, 10);

    // Consome o token e troca a senha na mesma transação: só uma requisição
    // consegue usar o link, mesmo se duas chegarem ao mesmo tempo.
    const consumed = await db.transaction(async (tx) => {
      const [claimed] = await tx
        .update(passwordResetTokens)
        .set({ usedAt: now })
        .where(
          and(
            eq(passwordResetTokens.tokenHash, tokenHash),
            isNull(passwordResetTokens.usedAt),
            gt(passwordResetTokens.expiresAt, now),
          ),
        )
        .returning({ userId: passwordResetTokens.userId });

      if (!claimed) return false;

      await tx
        .update(users)
        .set({
          password: hashedPassword,
          // Invalida todas as sessões abertas: quem redefine a senha pode
          // estar justamente recuperando uma conta comprometida.
          sessionVersion: sql`${users.sessionVersion} + 1`,
          // O link chegou pelo e-mail cadastrado: isso também confirma o
          // e-mail (mantém a data original se já estava confirmado).
          emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, now())`,
        })
        .where(eq(users.id, claimed.userId));

      return true;
    });

    if (!consumed) {
      return {
        message: "Link de redefinição inválido ou expirado.",
      };
    }
  } catch {
    return {
      message: "Não foi possível redefinir a senha.",
    };
  }

  redirect("/login");
}
