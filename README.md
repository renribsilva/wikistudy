# WikiStudy

Aplicação web (Next.js) com contas próprias, login com e-mail e senha ou com
Google, e integração com um MediaWiki: quem quer colaborar com a wiki pede a
conta de colaborador pelo WikiStudy, e a edição acontece por aqui.

## O que o app tem

- **Contas:** cadastro, login com e-mail e senha ou com Google, redefinição de
  senha por e-mail e exclusão de conta.
- **Configurações** (`/dashboard/settings`, exige login):
  - **Conta:** nome, avatar, senha e exclusão da conta.
  - **Aparência:** seis temas (claro, escuro, Tokyo Night, Cafeteria, Savana e
    Terracota), salvos no perfil.
  - **Conta MediaWiki:** tornar-se colaborador, reativar, desvincular e excluir a
    conta da wiki.
- **Páginas legais:** termos de uso, privacidade e cookies.
- **Imagem de compartilhamento** (Open Graph) gerada em `/api/og`, com um
  parâmetro opcional `?theme=` (um dos seis temas).

## Stack

- Next.js 16 (App Router, Server Actions, `proxy.ts`) e React 19
- TypeScript (`strict: false` no `tsconfig.json`; veja "Convenções")
- PostgreSQL **18 ou superior** (os IDs usam `uuidv7()` nativo), com Drizzle ORM
  e `drizzle-kit` para migrations. Em produção: Neon
- Sessão em cookie JWT (`jose`, HS256), senhas com `bcryptjs`, validação com `zod`
- E-mails transacionais por um serviço próprio (SMTP do Gmail), chamado por HTTP
- MediaWiki 1.46 (servidor separado, fora deste repositório)
- Testes com o executor nativo do Node (`node:test`) e `tsx`

## Requisitos

- Node.js compatível com o Next 16
- Um banco PostgreSQL 18+ (por exemplo, um projeto no Neon)
- Um serviço de e-mail com a API descrita em "Variáveis de ambiente"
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

| Variável                                                               | Para que serve                                                                                                                                                                      |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `WIKISTUDY_DATABASE_URL`                                               | String de conexão do PostgreSQL                                                                                                                                                     |
| `SESSION_SECRET`                                                       | Chave que assina o cookie de sessão (mínimo de 32 caracteres)                                                                                                                       |
| `EMAIL_ENCRYPTION_KEY`                                                 | Chave do AES-256-GCM que cifra o e-mail no banco, em base64 e com 32 bytes                                                                                                          |
| `EMAIL_LOOKUP_SECRET`                                                  | Segredo do HMAC usado no índice de busca do e-mail e nas chaves do rate limit                                                                                                       |
| `EMAIL_SERVICE_URL`                                                    | URL base do serviço de e-mail próprio (SMTP do Gmail), sem barra final. O app chama `POST /v1/emails`                                                                               |
| `EMAIL_SERVICE_API_KEY`                                                | Chave enviada no cabeçalho `x-api-key` ao serviço de e-mail                                                                                                                         |
| `NEXT_PUBLIC_APP_URL`                                                  | URL pública do app, sem barra final. Entra nos links dos e-mails e nos metadados do site. Em produção, se vazia, usa `https://wikistudy.vercel.app`                                 |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`      | Login com Google (OAuth 2.0 / OpenID Connect)                                                                                                                                       |
| `MEDIAWIKI_URL`                                                        | URL base do MediaWiki (sem barra final). Obrigatória no fluxo de colaborador                                                                                                        |
| `MW_BUREAUCRAT_USERNAME`, `MW_BUREAUCRAT_PASSWORD`                     | Conta usada pelo servidor para criar contas na wiki e executar mesclagens                                                                                                           |
| `MW_PASSWORD_ENCRYPTION_KEY`                                           | Chave que cifra a credencial da conta da wiki guardada no banco, em base64 e com 32 bytes                                                                                           |
| `MEDIAWIKI_INSTITUTIONAL_USERNAME`                                     | Conta institucional da wiki que recebe o conteúdo das contas excluídas (mesclagem)                                                                                                  |
| `WIKISTUDY_ORIGINS`                                                    | Origens permitidas nas rotas da wiki, separadas por vírgula. Cada uma no formato exato `https://dominio` ou `http://localhost:3000` (sem barra final)                               |
| `SKIP_MEDIAWIKI_EMAIL_VERIFICATION`, `SKIP_MEDIAWIKI_LINK_RESTRICTION` | Só em desenvolvimento (`NODE_ENV=development`) e com o valor `true`: dispensam o e-mail confirmado e a restrição de vínculo ao testar o fluxo de colaborador. Ignoradas em produção |

Para gerar uma chave de 32 bytes em base64: `openssl rand -base64 32`.

Trocar `EMAIL_LOOKUP_SECRET` ou `EMAIL_ENCRYPTION_KEY` com usuários já
cadastrados faz esses usuários deixarem de ser encontrados no login. Defina-os
uma vez e use valores **diferentes** em cada ambiente.

## Scripts

| Comando                       | O que faz                                              |
| ----------------------------- | ------------------------------------------------------ |
| `npm run dev`                 | Servidor de desenvolvimento                            |
| `npm run build` / `npm start` | Build e execução de produção                           |
| `npm test`                    | Testes unitários (`tests/`)                            |
| `npm run lint` / `lint:fix`   | ESLint                                                 |
| `npm run db:generate`         | Gera uma migration a partir de mudanças no `schema.ts` |
| `npm run db:migrate`          | Aplica as migrations pendentes                         |

As migrations ficam em `src/app/lib/databases/mediawiki-database/migrations/`. Depois de mudar o
`schema.ts`, rode `db:generate`, **leia o `migration.sql` gerado** e só então
`db:migrate`.

## Estrutura do projeto

```
src/
  app/
    api/              Rotas HTTP: login com Google, sessão expirada,
                      confirmação de e-mail (redirecionamento), rotas da
                      MediaWiki e a imagem Open Graph
    dashboard/        Área logada; /dashboard/settings exige sessão
    login/, signup/   Entrar, cadastrar, esqueci a senha e redefinir a senha
    verify-email/     Página do link de confirmação de e-mail
    tos/, privacy/, cookies/   Páginas legais
    lib/
      auth/           Ações de cadastro e login, e-mail, validação e redirecionamento seguro
      authorization/  DAL: confere a sessão no banco a cada requisição
      databases/mediawiki-database       Conexão, schema (Drizzle) e migrations
      email/          Cliente do serviço de e-mail e modelos das mensagens
      mediawiki/      Criação, reativação e desvinculação de contas; lease; mesclagem
      rate-limit/     Limite de tentativas (tabela rate_limits)
      session/        Cookie JWT da sessão
      settings/       Ações de Configurações (nome, avatar, senha, tema, exclusões)
      themes/         Temas disponíveis
  components/tsx/     Botões, campos, barra lateral, telas de Configurações
  proxy.ts            Redirecionamentos e proteção das rotas
tests/                Testes unitários (espelham a estrutura de src/)
docs/mediawiki/       Diagramas do fluxo (PlantUML em puml/, imagens em svg/)
scripts/              Ferramentas de desenvolvimento
```

## Testes

`npm test` roda os arquivos `tests/**/*.test.ts` com o executor nativo do Node
(`node --import tsx --test`), sem banco nem rede. Hoje cobrem as funções puras
de segurança e formatação: o destino seguro após o login, a normalização de IP e
a mensagem de espera do rate limit. Novos testes seguem o padrão
`tests/<área>/<nome>.test.ts`, importando o código por caminho relativo.

## Autenticação e contas

- **Cadastro e login** com e-mail e senha (bcrypt, custo 10). A senha tem de 8 a
  72 caracteres, com letra, número e caractere especial (o bcrypt ignora o que
  passa de 72 bytes). O e-mail é guardado cifrado, com um índice HMAC para busca.
  No login, e-mails sem conta gastam o mesmo tempo de um login errado, para não
  revelar quais existem.
- **Login com Google.** Contas criadas pelo Google já nascem com o e-mail
  verificado e podem definir uma senha depois, em Configurações. O fluxo usa um
  `state` guardado em cookie.
- **Destino após o login.** O `callbackUrl` só aceita caminhos internos de
  `/dashboard` (`getSafeCallbackUrl`); qualquer outro valor cai em `/dashboard`.
- **Confirmação de e-mail.** Só é exigida para virar colaborador na wiki: o
  cadastro não envia e-mail. Na página de colaborador, o botão "Enviar e-mail de
  confirmação" manda um link que vale 24 h e abre `/verify-email`; a confirmação
  acontece no clique do botão dessa página (abrir o link não consome o token). O
  token é guardado apenas como hash. Contas do Google já nascem confirmadas.
- **Sessões.** O cookie `session` (httpOnly, `SameSite=Lax`, `Secure` em
  produção, sem validade própria) carrega `userId` e `sv` (versão da sessão) e o
  JWT vale 24 h. A cada requisição, a DAL compara `sv` com
  `users.session_version`. Trocar ou redefinir a senha incrementa a versão e
  derruba as demais sessões.
- **Redefinição de senha.** Link com token de uso único, válido por 30 min. O
  e-mail é enviado depois da resposta, e a mensagem na tela é a mesma exista ou
  não a conta.
- **Exclusão de conta.** Pede a senha (ou a palavra "excluir", nas contas sem
  senha). Se houver conta na wiki, ela é mesclada e excluída antes (veja
  "Exclusão e mesclagem").

## Rate limiting

Todo o controle de tentativas usa `checkRateLimit` (`src/app/lib/rate-limit/`),
com a tabela `rate_limits`: janela fixa, contagem atômica
(`INSERT ... ON CONFLICT DO UPDATE`) e relógio do banco. A chave é
`ação:escopo:HMAC(identificador)`; só o hash é guardado, nunca o IP nem o e-mail.
O IP vem de `x-real-ip` / `x-forwarded-for` (confiável na Vercel) e, em IPv6, é
normalizado para o prefixo /64. Se o banco falhar, o limite deixa passar
(fail-open).

| Ação                       | Onde                       | Limite                                                         |
| -------------------------- | -------------------------- | -------------------------------------------------------------- |
| `login`                    | Entrar                     | 20 por IP, 5 por e-mail+IP e 30 por e-mail (global), em 15 min |
| `signup`                   | Cadastro                   | 5 por IP e 3 por e-mail, em 1 h                                |
| `forgot`                   | Esqueci a senha            | 5 por IP, 3 por e-mail+IP e 10 por e-mail (global), em 1 h     |
| `resend-verification`      | Enviar confirmação         | 10 por IP e 5 por usuário, em 1 h (mais 60 s entre envios)     |
| `wiki-create`              | Criar conta de colaborador | 10 por usuário, em 1 h                                         |
| `reactivate`               | Reativar conta da wiki     | 10 por usuário, em 1 h                                         |
| `unlink`                   | Desvincular conta da wiki  | 10 por usuário, em 1 h                                         |
| `delete-account`           | Excluir conta              | 5 por usuário, em 15 min                                       |
| `delete-mediawiki-account` | Excluir conta da wiki      | 5 por usuário, em 15 min                                       |
| `wiki-created-daily`       | Contas MediaWiki novas     | 3 por usuário, em 24 h (conta só quando a conta é criada)      |

A troca de senha em Configurações tem um limite próprio (5 erros em 15 min), nas
colunas `password_attempts*` da tabela `users`.

Em desenvolvimento o IP aparece como `unknown`, então todos os testes dividem o
mesmo contador de IP. Para limpar contadores de teste:
`DELETE FROM rate_limits WHERE window_start > now() - interval '30 minutes';`

## Integração com o MediaWiki

- O botão "Tornar-se colaborador" cria uma conta na wiki no grupo `user`, com as
  permissões `read`, `edit`, `createpage` e `createtalk`. Ninguém recebe `sysop`
  automaticamente (`AUTO_GRANT_SYSOP = false`).
- A credencial da conta na wiki fica cifrada no banco
  (`MW_PASSWORD_ENCRYPTION_KEY`).
- O nome da conta na wiki é determinístico (`WS<id do usuário>`): quem recria a
  conta recebe o mesmo nome, com outro id na wiki.
- Diagramas do fluxo: `docs/mediawiki/` (fontes PlantUML em `puml/`, imagens em
  `svg/`).

### Operações

| Operação                                 | O que faz                                               | Exige                                                           |
| ---------------------------------------- | ------------------------------------------------------- | --------------------------------------------------------------- |
| `POST /api/mediawiki/create-account`     | Cria (ou recupera) a conta na wiki e vira colaborador   | Sessão, origem, e-mail confirmado, `wiki-create`, limite diário |
| `POST /api/mediawiki/reactivate-account` | Volta a colaborador usando a conta já vinculada         | Sessão, origem, e-mail confirmado, `reactivate`                 |
| `POST /api/mediawiki/unlink-account`     | Sai do modo colaborador e mantém a conta da wiki        | Sessão, origem, `unlink`                                        |
| Action `deleteMediaWikiAccount`          | Mescla e exclui a conta da wiki; a conta WikiStudy fica | Senha (ou "excluir"), `delete-mediawiki-account`                |
| Action `deleteAccount`                   | Exclui a conta WikiStudy e, se houver, a da wiki        | Senha (ou "excluir"), `delete-account`                          |

"Origem" é a conferência do cabeçalho `Origin` com `WIKISTUDY_ORIGINS` (só nas
rotas; as actions usam a proteção de origem do próprio Next). O limite diário
(`wiki-created-daily`, 3 contas novas por usuário em 24 h) só conta quando uma
conta é de fato criada.

### Lock distribuído (lease)

As cinco operações acima rodam sob o mesmo lease por usuário
(`withAccountLease`), então nunca correm ao mesmo tempo para a mesma pessoa:

- O lock fica na tabela `mediawiki_account_creation_locks`, com validade de
  180 s, renovada a cada 30 s, e um _fencing token_ que cresce a cada aquisição.
- Toda gravação local confere o lease dentro da própria transação
  (`assertLeaseTokenActiveInTx`), então quem perdeu o lease não consegue gravar.
- Chamadas externas à wiki recebem o `signal` do lease, exceto a mesclagem da
  exclusão, que é irreversível e não é abortada no meio.

### Respostas de erro das rotas

| Código                          | HTTP | Quando                                               |
| ------------------------------- | ---- | ---------------------------------------------------- |
| `ORIGIN_NOT_ALLOWED`            | 403  | `Origin` ausente ou fora de `WIKISTUDY_ORIGINS`      |
| `UNAUTHENTICATED`               | 401  | Sessão ausente ou expirada (criação)                 |
| `EMAIL_NOT_VERIFIED`            | 403  | E-mail ainda não confirmado                          |
| `TOO_MANY_ATTEMPTS`             | 429  | Limite de tentativas da ação                         |
| `DAILY_ACCOUNT_LIMIT`           | 429  | Já criou 3 contas na wiki nas últimas 24 h           |
| `ACCOUNT_CREATION_IN_PROGRESS`  | 409  | Outra operação da mesma pessoa está em andamento     |
| `ACCOUNT_OPERATION_INTERRUPTED` | 409  | O lease foi perdido no meio; é seguro tentar de novo |

### Exclusão e mesclagem

Excluir a conta da wiki não apaga o conteúdo: ele é mesclado na conta
institucional (`MEDIAWIKI_INSTITUTIONAL_USERNAME`) pela API
`action=wikistudymerge`, da extensão **WikiStudyMerge** (sobre a UserMerge), e só
então a conta de origem é removida. A extensão guarda cada operação (`merging`,
`merged`, `deleting`, `completed`) e é idempotente: repetir uma operação já
concluída responde sucesso. O app só remove o vínculo local depois do sucesso na
wiki. Se o lease se perder entre as duas etapas, o usuário vê "Sua conta
MediaWiki já foi excluída, mas a operação foi interrompida" e, ao tentar de novo,
a exclusão local termina.

### Lado do servidor do MediaWiki

O servidor do MediaWiki é mantido à parte. O que o app espera dele:

- `$wgGroupPermissions` com `*` e `user` sem permissões por padrão e depois
  `read` (e, em `user`, `edit`, `createpage`, `createtalk`) liberados;
  `bureaucrat` com `createaccount`.
- Uma conta com direito de criar contas, cujas credenciais vão em
  `MW_BUREAUCRAT_USERNAME` e `MW_BUREAUCRAT_PASSWORD`. Dê a ela o menor poder
  possível.
- A API em `${MEDIAWIKI_URL}/api.php` acessível a partir do servidor do app.
- As extensões **UserMerge** e **WikiStudyMerge** (esta última é própria e fica no
  repositório do servidor do MediaWiki). A conta do `MW_BUREAUCRAT_*` precisa do
  direito `usermerge`. Em `extension.json`, `MessagesDirs` deve apontar para
  `i18n`, para as mensagens de erro da API aparecerem em texto.

## Segurança

- **Cabeçalhos** (em `next.config.ts`): `Strict-Transport-Security`,
  `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`,
  `Permissions-Policy` e uma `Content-Security-Policy` enxuta
  (`frame-ancestors 'none'`, `base-uri 'self'`, `object-src 'none'`,
  `form-action 'self'`). O app não anuncia o framework (`X-Powered-By`).
- **Sessão conferida no banco** a cada requisição (veja "Autenticação e contas").
- **Rotas sensíveis** conferem a origem, a sessão e o rate limit.
- **E-mails e credenciais da wiki** ficam cifrados no banco.

Encontrou uma vulnerabilidade? Não abra uma issue pública. Avise o mantenedor
por mensagem privada.

## Convenções

- **`strict: false`.** Com essa opção, o TypeScript não estreita uniões
  discriminadas por boolean (`{ ok: true } | { ok: false; error: string }`).
  Para resultados de Server Actions, use tipos "planos":
  `{ ok: boolean; error?: string }`.
- Arquivos com `"use server"` só podem exportar funções assíncronas.
- Rotas e actions sensíveis: valide a sessão pela DAL (`src/app/lib/authorization/dal.ts`),
  confira a origem nas rotas `POST` e aplique rate limit.
- O Next deste projeto tem diferenças em relação às versões anteriores; consulte
  `AGENTS.md` antes de mexer em convenções do framework.

## Deploy (Vercel)

1. Defina todas as variáveis da tabela acima no projeto (sem aspas).
2. Rode `npm run db:migrate` contra o banco de produção antes de publicar mudanças
   de schema.
3. Faça um novo deploy depois de alterar variáveis de ambiente: elas só valem
   para deploys feitos depois da mudança.
4. Confira os limites de envio da conta Gmail usada no serviço de e-mail (cerca de
   500 mensagens por dia em contas pessoais); passando disso, os e-mails deixam de
   sair.

## Licença

GNU General Public License v2. Veja o arquivo `LICENSE`.
