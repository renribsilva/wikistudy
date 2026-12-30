# Regras de planejamento de estudos — WikiStudy e Timefold

## 1. Objetivo

O WikiStudy utiliza o Timefold Solver para distribuir sessões de estudo e revisão no calendário do estudante.

A arquitetura divide as responsabilidades:

- **WikiStudy:** define regras pedagógicas, prioridades, tempos mínimos e acompanha a aprendizagem.
- **Estudante:** informa disponibilidade, define prioridades pessoais e escolhe conteúdos e duração das revisões.
- **Timefold:** seleciona e posiciona sessões no calendário.

Este documento distingue as funcionalidades já implementadas dos requisitos ainda pendentes.

# PARTE I — FUNCIONALIDADES IMPLEMENTADAS

## 2. Infraestrutura

| Componente              | Implementação           |
| ----------------------- | ----------------------- |
| Java                    | 21                      |
| Quarkus                 | 3.40.1.2                |
| Timefold Solver         | Community Edition 2.9.0 |
| Maven                   | Build                   |
| REST API                | Integração              |
| Jackson                 | JSON                    |
| Granularidade utilizada | **15 minutos**          |

A implementação parte do quickstart do Timefold, preservando sua infraestrutura e adaptando os modelos ao domínio WikiStudy.

## 3. Arquitetura

Fluxo implementado:

```text
WikiStudy
    |
    v
ScheduleRequest
    |
    v
ScheduleConvertor
    |
    v
Timetable
    |
    v
Timefold Solver
    |
    v
Timetable otimizado
    |
    v
ScheduleConvertor
    |
    v
Resposta REST
    |
    v
WikiStudy
```

### Componentes

| Componente                    | Responsabilidade                        |
| ----------------------------- | --------------------------------------- |
| `ScheduleRequest`             | DTO de entrada e saída                  |
| `ScheduleConvertor`           | Conversão entre DTO e modelo do Solver  |
| `Timetable`                   | Modelo de planejamento                  |
| `StudyUnit`                   | Unidade de estudo                       |
| `TimeGrain`                   | Instante possível para início de sessão |
| `AvailabilityWindow`          | Intervalo disponível                    |
| `TimetableConstraintProvider` | Restrições do Solver                    |

## 4. Contrato atual da API

### Criar planejamento

```http
POST /v1/schedules
```

Autenticação:

```http
Authorization: Bearer <TIMEFOLD_API_KEY>
```

### Estrutura do payload

```json
{
  "config": {},
  "modelInput": {
    "contentVersion": "1.0.0",
    "timeConfiguration": {
      "granularityInMinutes": 15,
      "days": [
        {
          "startDateTime": "2027-01-04T19:00:00-03:00",
          "endDateTime": "2027-01-04T22:00:00-03:00"
        }
      ]
    },
    "units": [
      {
        "id": "concept-001",
        "durationInMinutes": 45,
        "priority": 90,
        "prerequisiteIds": [],
        "pinned": false
      },
      {
        "id": "concept-002",
        "durationInMinutes": 30,
        "priority": 80,
        "prerequisiteIds": ["concept-001"],
        "pinned": false
      }
    ]
  }
}
```

O DTO atual contempla:

- `contentVersion`
- `timeConfiguration`
- `granularityInMinutes`
- `days`
- `id`
- `durationInMinutes`
- `priority`
- `prerequisiteIds`
- `startDateTime`
- `pinned`

**Limitação:** `durationInMinutes` ainda não diferencia tempo mínimo de tempo efetivamente alocado.

### Consultar planejamento

```http
GET /v1/schedules/{id}
```

A criação retorna `202 Accepted` e um identificador para consulta.

Estados observados:

| Estado              | Significado             |
| ------------------- | ----------------------- |
| `DATASET_CREATED`   | Planejamento criado     |
| `SOLVING_ACTIVE`    | Otimização em andamento |
| `SOLVING_COMPLETED` | Otimização concluída    |

## 5. Funcionalidades verificadas

- [x] Compilação do projeto.
- [x] Inicialização da API REST.
- [x] Autenticação por API Key.
- [x] Recebimento de solicitações.
- [x] Criação de planejamentos.
- [x] Consulta de planejamentos.
- [x] Conversão entre DTO e modelo interno.
- [x] Execução do Solver.
- [x] Retorno de horários calculados.
- [x] Finalização da execução.
- [x] Utilização de granularidade de 15 minutos no teste.

### Resultado do primeiro teste

```text
HTTP: 202 Accepted
solverStatus: SOLVING_COMPLETED
score: 0hard/0medium/0soft
validation: VALIDATION_NOT_SUPPORTED
```

O processamento foi concluído. Entretanto, o score e o resultado da validação não comprovam que as regras de negócio estejam implementadas corretamente.

# PARTE II — REQUISITOS A IMPLEMENTAR

## 6. Hierarquia curricular

A estrutura curricular será mantida pelo WikiStudy:

```text
Módulo
└── Tema
    └── Unidade temática
        └── Tópico
```

Cada elemento possui identificador próprio.

### Unidade programável

A unidade programável é o menor conteúdo que recebe uma sessão individual.

- Se a unidade temática possuir tópicos, cada tópico será programável.
- Se não possuir tópicos, a própria unidade temática será programável.
- Uma unidade temática com tópicos não recebe uma sessão adicional.

Exemplo:

```text
Unidade temática: Efeitos de sentido
├── Ironia
├── Ambiguidade
└── Intensificação
```

Nesse caso, existem três unidades programáveis.

**Responsável:** WikiStudy.

## 7. Responsabilidades do WikiStudy

O WikiStudy deverá:

- Identificar unidades programáveis e referências curriculares.
- Calcular prioridades pedagógicas e tempos mínimos.
- Informar disponibilidade e prioridades pessoais.
- Identificar pré-requisitos e elegibilidade.
- Manter estados de aprendizagem e histórico.
- Registrar conclusões e interrupções.
- Preparar sessões de revisão escolhidas pelo estudante.

O WikiStudy será a fonte de verdade dos dados curriculares e pedagógicos.

## 8. Responsabilidades do Timefold

O Timefold deverá:

- Selecionar unidades para o planejamento.
- Alocar uma sessão por unidade selecionada.
- Respeitar tempos mínimos, disponibilidade e pré-requisitos.
- Distribuir tempo adicional.
- Posicionar sessões de estudo e revisão.
- Respeitar o limite de uma revisão por dia.
- Buscar equilíbrio da carga diária.

O Timefold não deverá calcular prioridades pedagógicas, definir tempos mínimos, escolher conteúdos de revisão, alterar o currículo ou registrar conclusões.

## 9. Alocação de tempo

### Disponibilidade

A disponibilidade poderá variar diariamente. O Timefold deverá respeitar os intervalos informados pelo estudante.

### Tempo mínimo

O WikiStudy definirá o tempo mínimo obrigatório de cada unidade.

O Timefold nunca poderá reduzi-lo.

Se não houver disponibilidade suficiente, a unidade deverá permanecer sem agendamento.

### Tempo adicional

O tempo alocado poderá superar o mínimo, considerando:

- Prioridade pedagógica.
- Tempo mínimo.
- Tempo adicional já recebido.
- Disponibilidade restante.
- Equilíbrio entre unidades.

A fórmula de distribuição está pendente.

### Unidade não selecionada

Unidades não selecionadas permanecerão pendentes, com tempo alocado igual a zero.

## 10. Seleção com disponibilidade insuficiente

Quando não houver tempo para todas as unidades, o Timefold deverá:

1. Respeitar as restrições obrigatórias.
2. Priorizar relevância pedagógica para o ENEM.
3. Preservar os tempos mínimos.
4. Considerar pré-requisitos e complementaridade.
5. Deixar unidades não selecionadas como pendentes.

A seleção não deverá permitir que várias unidades de baixa prioridade compensem automaticamente a exclusão de uma unidade muito mais relevante.

A função de score está pendente.

## 11. Replanejamento

Alterações de disponibilidade, prioridades, conclusão, interrupção ou dados pedagógicos poderão exigir um novo planejamento.

O WikiStudy deverá atualizar os dados, solicitar uma nova execução ao Timefold e registrar a nova versão.

Regras:

- Sessões passadas não serão reescritas.
- Conteúdos concluídos não retornarão ao planejamento.
- Conteúdos pendentes poderão ser reprogramados.
- Alocações futuras poderão mudar.
- O histórico das versões pertencerá ao WikiStudy.

## 12. Sessões e interrupções

Cada unidade programável receberá uma única sessão, sem divisão automática entre dias.

Não existe duração máxima geral definida.

Pausas e Pomodoro ficarão fora do Timefold.

### Conclusão integral

Uma sessão só receberá crédito quando concluída integralmente.

Exemplo:

```text
Planejado: 120 minutos
Executado: 50 minutos
Estado: interrompida
Crédito: 0 minutos
Tempo necessário novamente: 120 minutos
```

O estudante poderá confirmar a conclusão sem utilizar o cronômetro. O WikiStudy registrará o estado final.

## 13. Estados de aprendizagem

O WikiStudy controlará:

| Estado       | Significado                   |
| ------------ | ----------------------------- |
| Pendente     | Ainda precisa ser estudado    |
| Planejada    | Possui sessão no calendário   |
| Em andamento | Execução iniciada             |
| Interrompida | Execução não concluída        |
| Concluída    | Conclusão integral confirmada |

Uma sessão agendada não significa que o conteúdo foi estudado ou aprendido.

## 14. Horizonte de planejamento

O planejamento começará quando o estudante o iniciar e terminará uma semana antes da data do ENEM.

Todas as sessões deverão ser posicionadas dentro desse intervalo.

## 15. Prioridades pedagógicas

As prioridades serão calculadas pelo WikiStudy com base na frequência histórica das habilidades do ENEM.

A agregação seguirá a hierarquia curricular:

- **Tópico:** frequência histórica das habilidades relacionadas.
- **Unidade temática:** prioridade dos tópicos ou habilidades diretamente relacionadas, quando não houver tópicos.
- **Tema:** relevância das unidades temáticas.
- **Módulo:** relevância pedagógica e prioridade pessoal do estudante.

O cálculo não deverá utilizar simplesmente médias aritméticas. Deverá evitar distorções causadas pela quantidade de tópicos, repetição de habilidades e distribuição desigual das frequências.

As fórmulas de agregação, normalização e combinação com prioridades pessoais estão pendentes.

O WikiStudy fornecerá as prioridades prontas ao Timefold.

## 16. Dados necessários para a integração

O contrato deverá evoluir para contemplar:

### Unidades programáveis

- Identificador e tipo.
- Referências curriculares.
- Prioridade pedagógica.
- Tempo mínimo.
- Pré-requisitos.
- Elegibilidade.
- Fixação de horário, quando aplicável.

### Disponibilidade

- Dias e intervalos disponíveis.
- Intervalos bloqueados.
- Horizonte.
- Granularidade de 15 minutos.

### Prioridades pessoais

- Identificador do módulo.
- Prioridade atribuída pelo estudante.

### Revisões

- Identificador da sessão.
- Conteúdos escolhidos pelo estudante.
- Duração definida pelo estudante.
- Informações necessárias para posicionamento.

## 17. Granularidade e distribuição

A granularidade utilizada pelo serviço é de **15 minutos**.

As durações deverão respeitar essa granularidade sem reduzir os tempos mínimos obrigatórios.

Regras adicionais:

- Pré-requisito e dependente poderão ser agendados no mesmo dia, desde que a precedência seja respeitada.
- Não haverá intervalo obrigatório entre sessões.
- Deverá existir preferência por diversidade entre Linguagens, Matemática, Ciências Humanas e Ciências da Natureza.

A diversidade será uma preferência subordinada às prioridades pedagógicas e às restrições obrigatórias.

## 18. Pré-requisitos

- Cada pré-requisito possuirá identificador próprio e duração fixa de **15 minutos**.
- Um pré-requisito compartilhado será programado uma única vez.
- Sua sessão deverá terminar antes do início da unidade dependente.
- Pré-requisitos concluídos não serão reprogramados.
- Pré-requisitos pendentes deverão ser incluídos quando necessários.
- Pré-requisitos interrompidos continuarão pendentes e bloquearão seus dependentes.

**WikiStudy:** cadastra relações, controla estados e informa quais pré-requisitos precisam ser programados.

**Timefold:** posiciona as sessões e respeita a precedência.

A agregação de prioridade para pré-requisitos compartilhados ainda precisa ser definida.

## 19. Revisões espaçadas

As revisões serão sessões independentes das unidades curriculares de estudo novo.

Regras:

- O estudante escolherá livremente os conteúdos.
- O estudante definirá a duração, com mínimo de 30 minutos.
- Poderá existir, no máximo, uma sessão de revisão por dia.
- O WikiStudy registrará as escolhas e enviará a sessão pronta.
- O Timefold apenas posicionará a sessão.
- A duração e os conteúdos escolhidos não poderão ser alterados pelo Timefold.

As revisões também entrarão no cálculo de equilíbrio da carga diária.

| Característica | Estudo novo                                  | Revisão                                   |
| -------------- | -------------------------------------------- | ----------------------------------------- |
| Seleção        | Timefold                                     | Estudante                                 |
| Preparação     | WikiStudy                                    | WikiStudy                                 |
| Duração        | Mínimo do WikiStudy, com adicional permitido | Definida pelo estudante, mínimo de 30 min |
| Agendamento    | Timefold                                     | Timefold                                  |
| Frequência     | Conforme disponibilidade                     | Máximo de uma por dia                     |

## 20. Equilíbrio da carga diária

O Timefold deverá buscar uma distribuição equilibrada da carga entre os dias disponíveis.

O cálculo considerará:

- Disponibilidade diária.
- Quantidade e duração das sessões de estudo novo.
- Sessões de revisão.
- Distribuição da carga no horizonte.

O equilíbrio será uma preferência, não uma restrição absoluta.

Ordem de importância:

1. Restrições obrigatórias.
2. Tempos mínimos.
3. Prioridade pedagógica.
4. Regras de revisão.
5. Equilíbrio diário.
6. Diversidade entre áreas.

# PARTE III — PENDÊNCIAS DE IMPLEMENTAÇÃO

## 21. Funcionalidades pendentes

| Funcionalidade                           | Situação                      |
| ---------------------------------------- | ----------------------------- |
| Hierarquia e referências curriculares    | Integração pendente           |
| Identificação de unidades programáveis   | Integração pendente           |
| Separação entre tempo mínimo e alocado   | Pendente                      |
| Seleção com disponibilidade insuficiente | Pendente                      |
| Distribuição de tempo adicional          | Pendente                      |
| Priorização pedagógica                   | Integração pendente           |
| Prioridade pessoal dos módulos           | Integração pendente           |
| Pré-requisitos compartilhados            | Validação pendente            |
| Controle de elegibilidade                | Integração pendente           |
| Preservação de sessões fixadas           | Validação pendente            |
| Replanejamento e versões                 | Integração pendente           |
| Controle de estados de aprendizagem      | Responsabilidade do WikiStudy |
| Conclusão integral e interrupções        | Integração pendente           |
| Revisões espaçadas                       | Pendente                      |
| Limite de uma revisão por dia            | Pendente                      |
| Equilíbrio diário                        | Pendente                      |
| Diversidade entre áreas                  | Pendente                      |
| Testes automatizados das regras          | Pendente                      |

### Decisões funcionais estabelecidas

| Regra                | Definição                                      |
| -------------------- | ---------------------------------------------- |
| Unidade programável  | Tópico ou unidade temática sem tópicos         |
| Sessões por unidade  | Uma                                            |
| Divisão entre dias   | Não permitida                                  |
| Tempo mínimo         | Definido pelo WikiStudy                        |
| Tempo adicional      | Permitido                                      |
| Seleção insuficiente | Unidades podem permanecer pendentes            |
| Replanejamento       | Nova versão                                    |
| Histórico            | WikiStudy                                      |
| Conclusão            | Integral                                       |
| Horizonte            | Até uma semana antes do ENEM                   |
| Granularidade        | 15 minutos                                     |
| Pré-requisito        | 15 minutos, programado uma vez                 |
| Precedência          | Obrigatória                                    |
| Pomodoro             | Fora do Timefold                               |
| Revisões             | Máximo de uma por dia                          |
| Duração da revisão   | Escolhida pelo estudante, mínimo de 30 minutos |
| Conteúdos da revisão | Escolhidos pelo estudante                      |
| Equilíbrio diário    | Preferência de otimização                      |

### Próximas etapas

1. Adequar o contrato de entrada e saída.
2. Representar unidades programáveis e tempos mínimos.
3. Implementar e testar disponibilidade e precedência.
4. Implementar seleção de unidades.
5. Implementar distribuição de tempo adicional.
6. Incorporar revisões espaçadas.
7. Implementar equilíbrio diário e diversidade.
8. Criar testes automatizados para cada regra.

Uma funcionalidade só deverá ser considerada implementada quando estiver representada no modelo e comprovada por testes.

## Princípio arquitetural

- **WikiStudy:** decide o que precisa ser estudado e sua relevância pedagógica.
- **Estudante:** define sua disponibilidade, prioridades pessoais e conteúdos de revisão.
- **Timefold:** organiza as sessões no calendário, respeitando as regras recebidas.
