# WikiStudy

Aplicação web (Next.js) com contas próprias, login com e-mail e senha ou com
Google, e integração com um MediaWiki: quem quer colaborar com a wiki pede a
conta de colaborador pelo WikiStudy, e a edição acontece por aqui.

## Stack

- Next.js 16 (App Router, Server Actions, `proxy.ts`) e React 19
- TypeScript (`strict: false` no `tsconfig.json`; veja "Convenções")
- PostgreSQL **18 ou superior** (os IDs usam `uuidv7()` nativo), com Drizzle ORM
  e `drizzle-kit` para migrations. Em produção: Neon
- Sessão em cookie JWT (`jose`, HS256)
- E-mails transacionais com Resend
- MediaWiki 1.46 (servidor separado, fora deste repositório)

## Requisitos

- Node.js compatível com o Next 16
- Um banco PostgreSQL 18+ (por exemplo, um projeto no Neon)
- Uma instância do MediaWiki acessível pelo app (para o fluxo de colaborador)

## Como rodar localmente

```bash
npm install
cp .env.example .env.local   # preencha os valores (tabela abaixo)
npm run db:migrate           # aplica as migrations no banco
npm run dev
```

## Variáveis de ambiente

Todas ficam em `.env.local` (local) e nas variáveis do projeto na Vercel
(produção). **Nunca** commite valores reais. Na Vercel, digite os valores
**sem aspas**: lá elas fazem parte do valor.

| Variável                                                          | Para que serve                                                                                                                                                   |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                    | String de conexão do PostgreSQL                                                                                                                                  |
| `SESSION_SECRET`                                                  | Chave que assina o cookie de sessão                                                                                                                              |
| `EMAIL_ENCRYPTION_KEY`                                            | Chave do AES-256-GCM que cifra o e-mail no banco                                                                                                                 |
| `EMAIL_LOOKUP_SECRET`                                             | Segredo do HMAC usado no índice de busca do e-mail e nas chaves do rate limit                                                                                    |
| `RESEND_API_KEY`                                                  | Chave da API do Resend                                                                                                                                           |
| `RESEND_FROM`                                                     | Remetente. Formato `email@dominio` ou `Nome <email@dominio>`, sem aspas. Se vazio: `onboarding@resend.dev` (no plano free, o Resend só entrega ao dono da conta) |
| `NEXT_PUBLIC_APP_URL`                                             | URL pública do app; entra nos links dos e-mails                                                                                                                  |
| `NEXT_PUBLIC_SITE_URL`                                            | URL canônica do site (metadados); se vazio, usa `VERCEL_URL`                                                                                                     |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | Login com Google (OAuth 2.0 / OpenID Connect)                                                                                                                    |
| `MEDIAWIKI_URL`                                                   | URL base do MediaWiki (sem barra final). Obrigatória no fluxo de colaborador                                                                                     |
| `MW_BUREAUCRAT_USERNAME`, `MW_BUREAUCRAT_PASSWORD`                | Conta usada pelo servidor para criar contas na wiki                                                                                                              |
| `MW_PASSWORD_ENCRYPTION_KEY`                                      | Chave que cifra a credencial da conta da wiki guardada no banco                                                                                                  |
| `WIKISTUDY_ORIGINS`                                               | Origens permitidas nas rotas da wiki, separadas por vírgula. Cada uma no formato exato `https://dominio`, sem barra no fim                                       |

Trocar `EMAIL_LOOKUP_SECRET` ou `EMAIL_ENCRYPTION_KEY` com usuários já
cadastrados faz esses usuários deixarem de ser encontrados no login. Defina-os
uma vez e use valores **diferentes** em cada ambiente.

## Scripts

| Comando                       | O que faz                                              |
| ----------------------------- | ------------------------------------------------------ |
| `npm run dev`                 | Servidor de desenvolvimento                            |
| `npm run build` / `npm start` | Build e execução de produção                           |
| `npm run lint` / `lint:fix`   | ESLint                                                 |
| `npm run db:generate`         | Gera uma migration a partir de mudanças no `schema.ts` |
| `npm run db:migrate`          | Aplica as migrations pendentes                         |

As migrations ficam em `src/app/lib/database/migrations/`. Depois de mudar o
`schema.ts`, rode `db:generate`, **leia o `migration.sql` gerado** e só então
`db:migrate`.

## Autenticação e contas

- **Cadastro e login** com e-mail e senha (bcrypt, custo 10). O e-mail é guardado
  cifrado, com um índice HMAC para busca.
- **Login com Google.** Contas criadas pelo Google já nascem com o e-mail
  verificado e podem definir uma senha depois, em Configurações.
- **Confirmação de e-mail.** Contas criadas por e-mail e senha precisam
  confirmar o e-mail para virar colaborador. O link vale 24 h, e o token é
  guardado apenas como hash.
- **Sessões.** O cookie `session` carrega `userId` e `sv` (versão da sessão). A
  cada requisição, a DAL compara `sv` com `users.session_version`. Trocar ou
  redefinir a senha incrementa a versão e derruba as demais sessões.
- **Redefinição de senha.** Link com token de uso único, válido por 30 min.
- **Exclusão de conta.** Pede a senha (ou a palavra "excluir", nas contas sem
  senha).

## Rate limiting

Todo o controle de tentativas usa `checkRateLimit` (`src/app/lib/rate-limit/`),
com a tabela `rate_limits`: janela fixa, contagem atômica
(`INSERT ... ON CONFLICT DO UPDATE`) e relógio do banco. A chave é
`ação:escopo:HMAC(identificador)`; só o hash é guardado, nunca o IP nem o e-mail.
O IP vem de `x-real-ip` / `x-forwarded-for` (confiável na Vercel) e, em IPv6, é
normalizado para o prefixo /64. Se o banco falhar, o limite deixa passar
(fail-open).

| Ação                  | Onde                       | Limite                                                     |
| --------------------- | -------------------------- | ---------------------------------------------------------- |
| `login`               | Entrar                     | 20 por IP e 5 por e-mail, em 15 min                        |
| `signup`              | Cadastro                   | 5 por IP e 3 por e-mail, em 1 h                            |
| `forgot`              | Esqueci a senha            | 5 por IP e 3 por e-mail, em 1 h                            |
| `resend-verification` | Reenviar confirmação       | 10 por IP e 5 por usuário, em 1 h (mais 60 s entre envios) |
| `wiki-create`         | Criar conta de colaborador | 10 por usuário, em 1 h                                     |
| `reactivate`          | Reativar conta da wiki     | 10 por usuário, em 1 h                                     |
| `unlink`              | Desvincular conta da wiki  | 10 por usuário, em 1 h                                     |
| `delete-account`      | Excluir conta              | 5 por usuário, em 15 min                                   |
| `wiki-created-daily`  | Contas MediaWiki novas     | 3 por usuário, em 24 h (conta só quando a conta é criada)  |

A troca de senha em Configurações tem um limite próprio (5 erros em 15 min), nas
colunas `password_attempts*` da tabela `users`.

Em desenvolvimento o IP aparece como `unknown`, então todos os testes dividem o
mesmo contador de IP. Para limpar contadores de teste:
`DELETE FROM rate_limits WHERE window_start > now() - interval '30 minutes';`

## Integração com o MediaWiki

- O botão "Tornar-se colaborador" cria uma conta na wiki no grupo `user`, com as
  permissões `read`, `edit`, `createpage` e `createtalk`. Ninguém recebe `sysop`
  automaticamente (`AUTO_GRANT_SYSOP = false`).
- A criação exige e-mail confirmado, origem permitida (`WIKISTUDY_ORIGINS`) e
  respeita o rate limit. É protegida por um lock distribuído com lease, para
  que duas requisições não criem a mesma conta.
- A credencial da conta na wiki fica cifrada no banco
  (`MW_PASSWORD_ENCRYPTION_KEY`).
- Diagramas do fluxo: `docs/mediawiki/` (fontes PlantUML em `puml/`, imagens em
  `svg/`).

### Lado do servidor do MediaWiki

O servidor do MediaWiki é mantido à parte. O que o app espera dele:

- `$wgGroupPermissions` com `*` e `user` sem permissões por padrão e depois
  `read` (e, em `user`, `edit`, `createpage`, `createtalk`) liberados;
  `bureaucrat` com `createaccount`.
- Uma conta com direito de criar contas, cujas credenciais vão em
  `MW_BUREAUCRAT_USERNAME` e `MW_BUREAUCRAT_PASSWORD`. Dê a ela o menor poder
  possível.
- A API em `${MEDIAWIKI_URL}/api.php` acessível a partir do servidor do app.

## Convenções

- **`strict: false`.** Com essa opção, o TypeScript não estreita uniões
  discriminadas por boolean (`{ ok: true } | { ok: false; error: string }`).
  Para resultados de Server Actions, use tipos "planos":
  `{ ok: boolean; error?: string }`.
- Arquivos com `"use server"` só podem exportar funções assíncronas.
- Rotas e actions sensíveis: valide a sessão pela DAL (`src/app/lib/authorization/dal.ts`),
  confira a origem nas rotas `POST` e aplique rate limit.

## Deploy (Vercel)

1. Defina todas as variáveis da tabela acima no projeto (sem aspas).
2. Rode `npm run db:migrate` contra o banco de produção antes de publicar mudanças
   de schema.
3. Faça um novo deploy depois de alterar variáveis de ambiente: elas só valem
   para deploys feitos depois da mudança.
4. Em produção, o Resend precisa de um domínio verificado para enviar a qualquer
   destinatário.

## Segurança

Encontrou uma vulnerabilidade? Não abra uma issue pública. Avise o mantenedor
por mensagem privada.
