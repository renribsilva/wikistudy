import { eq } from "drizzle-orm";
import { getUser } from "@/app/lib/authorization/dal";
import { db } from "@/app/lib/database/db";
import {
  mediawikiAccountPending,
  mediawikiAccounts,
  type UserRole,
} from "@/app/lib/database/schema";

const ROLE_META: Record<
  UserRole,
  {
    label: string;
    code: string;
    description: string;
  }
> = {
  user: {
    label: "Usuário padrão",
    code: "user",
    description:
      "Acesso básico à conta e às preferências do WikiStudy. Vincule uma conta do MediaWiki para se tornar colaborador.",
  },
  colab: {
    label: "Colaborador",
    code: "colab",
    description:
      "Conta vinculada ao MediaWiki com permissão para editar o conteúdo do WikiStudy.",
  },
  admin: {
    label: "Administrador",
    code: "admin",
    description:
      "Acesso administrativo completo ao sistema e às áreas de gestão e colaboração.",
  },
};

function getRoleMeta(role: UserRole) {
  return (
    ROLE_META[role] ?? {
      label: "Nível não identificado",
      code: String(role),
      description: "Nível de acesso atual associado à sua conta.",
    }
  );
}

function getWikiAccountStatusDescription(params: {
  hasAccount: boolean;
  isLinked: boolean;
  pendingStatus: string | null;
}): string {
  const { hasAccount, isLinked, pendingStatus } = params;

  if (isLinked) {
    return "Sua conta MediaWiki está ativa e vinculada para criar e editar artigos.";
  }

  if (hasAccount) {
    return "Sua conta MediaWiki continua ativa, mas está desvinculada do seu perfil WikiStudy. Reative no gerenciamento de vínculo abaixo para voltar a editar.";
  }

  if (pendingStatus === "CREATING" || pendingStatus === "CREATED") {
    return "Há uma criação de conta em andamento. Clique abaixo para concluir ou recuperar seu acesso.";
  }

  return "Nenhuma conta MediaWiki vinculada ao seu perfil. Crie sua conta abaixo para editar artigos.";
}

export async function getMediawikiPageData(emailParam?: string) {
  const user = await getUser();

  const emailFeedback =
    emailParam === "ok"
      ? "E-mail confirmado. Agora você pode se tornar colaborador."
      : emailParam === "invalido"
        ? "Link de confirmação inválido ou expirado. Peça um novo abaixo."
        : null;

  const [existingAccount, pendingAccount] = await Promise.all([
    db
      .select({
        mwUsername: mediawikiAccounts.mwUsername,
      })
      .from(mediawikiAccounts)
      .where(eq(mediawikiAccounts.userId, user.id))
      .limit(1)
      .then((rows) => rows[0]),

    db
      .select({
        mwUsername: mediawikiAccountPending.mwUsername,
        status: mediawikiAccountPending.status,
      })
      .from(mediawikiAccountPending)
      .where(eq(mediawikiAccountPending.userId, user.id))
      .limit(1)
      .then((rows) => rows[0]),
  ]);

  const mwUsername = existingAccount?.mwUsername?.trim() || null;
  const pendingStatus = pendingAccount?.status?.trim() || null;
  const hasAccount = Boolean(mwUsername);
  const isColabActive = user.role === "colab";
  const isLinked = hasAccount && isColabActive;
  const canReactivate = hasAccount && !isColabActive;

  return {
    roleMeta: getRoleMeta(user.role),
    emailVerified: user.emailVerified,
    emailFeedback,
    mwUsername,
    hasAccount,
    isLinked,
    canReactivate,
    statusDescription: getWikiAccountStatusDescription({
      hasAccount,
      isLinked,
      pendingStatus,
    }),
  };
}
