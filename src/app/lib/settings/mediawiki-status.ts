import { eq } from "drizzle-orm";
import { getUser } from "@/app/lib/authorization/dal";
import { db } from "@/app/lib/databases/wikistudy-database/db";
import {
  mediawikiAccountPending,
  mediawikiAccounts,
  type UserRole,
} from "@/app/lib/databases/wikistudy-database/schema";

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
      "O usuário padrão, sem conta MediaWiki vinculada, pode ler postagens públicas do WikiStudy, mas não pode criar nem editar conteúdos. Para obter essa permissão, crie uma conta no MediaWiki, o sistema usado pelo WikiStudy para gerenciar edições.",
  },
  colab: {
    label: "Editor do WikiStudy",
    code: "colab",
    description:
      "A sua conta WikiStudy está vinculada ao MediaWiki, o que permite criar e editar conteúdos na plataforma.",
  },
  admin: {
    label: "Administrador Do WikiStudy",
    code: "admin",
    description:
      "Esse tipo de vínculo da conta WikiStudy à MediaWiki garante acesso administrativo completo ao sistema e às áreas de gestão e colaboração.",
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
    return "Sua conta MediaWiki está ativa e vinculada para criar e editar artigos no WikiStudy. Este é o seu ID dentro do MediaWiki.";
  }

  if (hasAccount) {
    return "Sua conta MediaWiki continua ativa, mas está desvinculada do seu perfil. Reative no gerenciamento de vínculo abaixo para voltar a editar no WikiStudy.";
  }

  if (pendingStatus === "CREATING" || pendingStatus === "CREATED") {
    return "Há uma criação de conta em andamento. Clique abaixo para concluir ou recuperar seu acesso no WikiStudy.";
  }

  return "Nenhuma conta MediaWiki vinculada ao seu perfil. Crie sua conta abaixo para editar artigos no WikiStudy.";
}

export async function getMediawikiPageData(emailParam?: string) {
  const user = await getUser();

  const emailFeedback =
    emailParam === "ok"
      ? "E-mail confirmado. Agora você pode se tornar editor no WikiStudy."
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
