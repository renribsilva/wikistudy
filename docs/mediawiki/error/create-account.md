# Contrato da rota de criação e vinculação de conta MediaWiki

**Projeto:** WikiStudy\
**Rota:** `POST /api/mediawiki/create-account`\
**Commit revisado:** `40e36fa`\
**Escopo:** contrato HTTP entre a rota e o componente cliente
`CreateWikiAccountButton`.

Este documento descreve o comportamento implementado no commit indicado.
Ele trata dos resultados que a rota devolve e de como o cliente os
reconhece e apresenta.

## 1. Visão geral do fluxo HTTP

A rota executa as verificações nesta ordem:

1.  Valida o cabeçalho `Origin` contra as origens configuradas em
    `WIKISTUDY_ORIGINS`.
2.  Verifica a sessão do usuário.
3.  Consome uma tentativa do limite de requisições.
4.  Adquire o lease de criação da conta.
5.  Executa o fluxo de criação, recuperação ou verificação/vinculação.
6.  Devolve o `FlowResult` produzido pelo fluxo, preservando seu status
    HTTP.

As respostas de erro da rota seguem o formato:

```json
{
  "ok": false,
  "code": "CODIGO_DA_FALHA",
  "error": "Mensagem de erro"
}
```

O campo `code` identifica a condição de forma estável. O campo `error`
contém uma descrição produzida pelo servidor. No cliente, códigos
conhecidos têm prioridade sobre o texto de `error`.

## 2. Respostas de sucesso

A rota pode devolver três resultados positivos.

---

          HTTP `code`                     Significado       `alreadyExists`   `recovered`   `authenticated`

---

           200 `ACCOUNT_ALREADY_LINKED`   Conta local já             `true`       `false`            `true`
                                          vinculada,
                                          verificada e
                                          mantida ativa

           201 `ACCOUNT_CREATED`          Conta criada,             `false`       `false`            `true`
                                          vinculada e
                                          autenticada

           201 `ACCOUNT_RECOVERED`        Conta                     `false`        `true`            `true`
                                          anteriormente
                                          criada ou
                                          pendente
                                          recuperada e
                                          vinculada

---

O corpo de sucesso contém:

```json
{
  "ok": true,
  "code": "ACCOUNT_CREATED",
  "message": "Mensagem informativa",
  "username": "NomeDaConta",
  "role": "colab",
  "alreadyExists": false,
  "recovered": false,
  "authenticated": true
}
```

O campo `mwUserId` pode aparecer adicionalmente quando o identificador
foi obtido. Ele não é obrigatório para o reconhecimento do sucesso pelo
cliente.

### Validação no cliente

`isCreateAccountResponse()` reconhece sucesso somente quando:

- `ok` é `true`;
- `code` é um dos três códigos positivos previstos;
- `message`, `username` e `role` são strings;
- `alreadyExists`, `recovered` e `authenticated` são booleanos.

`formatActiveOkMessage()` apresenta uma mensagem específica para cada um
dos três resultados. Portanto, o cliente não confunde criação nova,
recuperação e conta já vinculada.

## 3. Falhas produzidas pela rota

### 3.1 Falhas de entrada, sessão e concorrência

---

                          HTTP `code`                           Mensagem apresentada
                                                                pelo cliente

---

                           403 `ORIGIN_NOT_ALLOWED`             A origem da
                                                                solicitação não foi
                                                                autorizada. Atualize
                                                                a página e tente
                                                                novamente.

                           401 `UNAUTHENTICATED`                Sua sessão expirou.
                                                                Entre novamente.

                           429 `TOO_MANY_ATTEMPTS`              Você realizou muitas
                                                                tentativas. Aguarde
                                                                um pouco antes de
                                                                tentar novamente.

                           409 `ACCOUNT_CREATION_IN_PROGRESS`   Já existe uma
                                                                operação de criação
                                                                de conta em
                                                                andamento. Aguarde
                                                                sua conclusão.

                           409 `CREATION_IN_PROGRESS`           Já existe uma
                                                                operação de criação
                                                                de conta em
                                                                andamento. Aguarde
                                                                sua conclusão.

                           409 `DISTRIBUTED_LOCK_LOST`          A operação perdeu a
                                                                autorização para
                                                                continuar. Tente
                                                                novamente.

---

`ORIGIN_NOT_ALLOWED` é devolvido quando o cabeçalho `Origin` não existe
ou não pertence à lista permitida. Uma configuração inválida ou ausente
de `WIKISTUDY_ORIGINS` provoca uma exceção e é convertida pela rota em
`INTERNAL_SERVER_ERROR`.

### 3.2 Falhas do fluxo de verificação, recuperação e persistência

Os códigos abaixo são emitidos pelo fluxo interno e encaminhados pela
rota com o status definido no respectivo resultado.

---

`code` Situação

---

`ACCOUNT_VERIFICATION_FAILED` Falha ao autenticar uma conta já
vinculada ou uma conta pendente
recuperada.

`BUREAUCRAT_LOGIN_FAILED` Falha na autenticação da sessão
burocrata necessária à operação.

`SYSOP_GROUP_CHECK_FAILED` Não foi possível consultar os
grupos da conta no MediaWiki.

`SYSOP_GROUP_GRANT_FAILED` Falha ao conceder o grupo `sysop`.

`SYSOP_GROUP_CONFIRMATION_FAILED` A concessão do grupo `sysop` não
pôde ser confirmada.

`ACCOUNT_USER_ID_LOOKUP_FAILED` Consulta do identificador da conta
inconclusiva.

`ACCOUNT_USER_ID_NOT_FOUND` O identificador esperado não foi
encontrado durante a recuperação.

`ACCOUNT_USER_ID_MISMATCH` O identificador retornado pelo
MediaWiki diverge do identificador
registrado.

`ACCOUNT_PERSIST_FAILED` Falha ao persistir a conta ou
sincronizar a função no banco.

`INVALID_PENDING_STATUS` Estado inválido no registro de
pendência.

`PENDING_RESET_FAILED` Falha ao reiniciar uma pendência
anteriormente marcada como
`FAILED`.

`PENDING_PREPARE_FAILED` Falha ao preparar o registro de
pendência.

`ACCOUNT_DETAILS_MISSING` O resultado de criação ou
reconciliação não contém os
detalhes esperados da conta.

`POST_CREATION_VERIFICATION_FAILED` A conta foi criada, mas a
autenticação posterior não foi
confirmada.

`INVALID_PENDING_USERNAME` Nome de usuário inválido no
registro pendente.

`PENDING_PASSWORD_DECRYPT_FAILED` Falha ao descriptografar a
credencial pendente.

---

No cliente, esses códigos recebem uma mensagem genérica em português:

> Não foi possível concluir a operação de criação ou vinculação da
> conta. Tente novamente mais tarde.

Essa escolha evita exibir mensagens técnicas ou textos não localizados
recebidos de serviços externos. Em contrapartida, não diferencia
visualmente cada causa específica.

### 3.3 Falhas encapsuladas da criação MediaWiki

---

                          HTTP `code`                      Comportamento

---

          Variável, conforme o `ACCOUNT_CREATION_FAILED`   Encapsula falhas retornadas por
             resultado interno                             `executeMediaWikiAccountCreation`.

---

O fluxo de criação retorna detalhes internos como falha de transporte,
timeout, rejeição do MediaWiki, nome de usuário já existente, resposta
inesperada ou falha de autenticação/concessão de permissões.
`account-flow.ts` encapsula essas falhas no código estável
`ACCOUNT_CREATION_FAILED`, preservando o status HTTP e o texto de erro
no campo `error`.

O cliente apresenta:

> Não foi possível concluir a operação de criação ou vinculação da
> conta. Tente novamente mais tarde.

Assim, mensagens técnicas ou em inglês originadas no MediaWiki não são
exibidas diretamente nesse caminho. A contrapartida é que mensagens
úteis e já localizadas --- por exemplo, a informação de que um nome de
usuário está em uso --- também ficam ocultas pela mensagem genérica. O
contrato atual prioriza uma apresentação uniforme e segura, não a
exposição de todos os motivos específicos da API externa.

### 3.4 Falha inesperada da rota

---

                          HTTP `code`                    Mensagem apresentada

---

                           500 `INTERNAL_SERVER_ERROR`   Ocorreu um erro
                                                         interno na WikiStudy.
                                                         Tente novamente mais
                                                         tarde.

---

Essa resposta cobre exceções não tratadas pelo fluxo, inclusive erros
inesperados na rota.

## 4. Resolução das mensagens de erro no cliente

A função `resolveFriendlyError(status, rawError, code)` segue esta
ordem:

1.  Procura uma mensagem específica para o código conhecido.
2.  Se não houver código reconhecido, avalia os status HTTP 401, 403,
    429, 504 e 502.
3.  Se ainda não houver correspondência, apresenta `rawError` quando ele
    é uma string não vazia.
4.  Se não houver mensagem utilizável, apresenta a mensagem genérica da
    WikiStudy.

Essa ordem é importante: o texto bruto do servidor não pode se sobrepor
a uma mensagem amigável já definida para um código conhecido.

Os códigos atualmente emitidos pela rota e pelo fluxo de criação estão
contemplados na função. Códigos futuros ou desconhecidos ainda podem
cair no fallback de `rawError`; portanto, ao introduzir um novo código
no servidor, deve-se também decidir e implementar sua mensagem de
apresentação no cliente.

## 5. Respostas inválidas, JSON e falhas de rede

No caminho de criação, o cliente lê o corpo como texto e tenta
interpretá-lo como JSON.

- JSON inválido: apresenta
  `Resposta inesperada do servidor (HTTP n). Tente novamente.`
- JSON válido, mas fora do contrato esperado: trata como resposta
  inesperada e usa os fallbacks de status/mensagem.
- Resposta de erro válida (`ok: false`): encaminha `status`, `error` e
  `code` para `resolveFriendlyError()`.
- Falha de rede ou exceção no `fetch`: apresenta
  `Falha de rede ao conectar com o servidor. Verifique sua conexão e tente novamente.`

Uma resposta só é considerada sucesso quando o corpo passa pela
validação estrutural, o status HTTP é de sucesso e `ok` é `true`.

## 6. Observações sobre o escopo

- Este contrato descreve a rota de criação, recuperação e
  verificação/vinculação. A função de resolução de erros também é
  reutilizada pelo fluxo de reativação, mas a reativação possui
  endpoint e resposta próprios.
- O status HTTP é preservado a partir do `FlowResult` interno; por
  isso, algumas falhas de serviços externos podem resultar em
  diferentes status.
- `mwUserId` é opcional na resposta positiva e não é requisito para o
  cliente reconhecer o sucesso.
- A atualização do cookie de sessão após a persistência é tratada como
  best effort no servidor; uma falha nessa atualização é registrada,
  mas não converte uma persistência já concluída em falha da rota.
- O cliente não valida uma correspondência rígida entre cada código
  positivo e um status HTTP específico; ele exige um status de sucesso
  e valida o código/campos do corpo.

## 7. Resultado da revisão do commit `40e36fa`

---

Área Resultado

---

Reconhecimento dos três sucessos Correto

Mensagem específica para cada Correto
sucesso

Validação estrutural do corpo de Correta
sucesso

Reconhecimento estrutural das Correto
falhas

Prioridade dos códigos conhecidos Corrigida
sobre `rawError`

Cobertura dos códigos de falha Completa
atualmente emitidos

Fallback para código desconhecido Presente

Fallback para JSON inválido e falha Presente
de rede

Exposição direta de mensagens Evitada
externas nos códigos conhecidos

---

**Conclusão:** no commit `40e36fa`, o contrato de respostas da rota e o
tratamento correspondente no cliente estão coerentes. A principal
limitação restante é deliberada: `ACCOUNT_CREATION_FAILED` e outros
erros agrupados são apresentados com mensagens genéricas, sem revelar ao
usuário o motivo específico que pode estar contido no erro interno.
