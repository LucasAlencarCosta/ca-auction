# Documentação de produto — Casa Áurea Leilões

> Casa de leilões online de itens colecionáveis (cartas via Scryfall). Esta pasta reúne a documentação de **produto** em português (pt-BR), em Markdown simples, pronta para importar no Notion. A documentação técnica (inglês) fica em `docs/engineering/` e o acompanhamento de entrega em `docs/delivery/`.

## 1. Índice

| Ordem | Documento | Para quê | Quem lê |
|---|---|---|---|
| 1 | [vision.md](vision.md) | Problema, objetivos, personas, escopo, critérios de sucesso, premissas, mapa do desafio para as features | Todos |
| 2 | [requirements.md](requirements.md) | Fonte detalhada: regras de negócio `BR-*`, features F00–F13, catálogo de recusas, casos de uso UC01–UC27 | Produto, desenvolvimento, QA |
| 3 | [requirements-index.md](requirements-index.md) | Tabela compacta das 99 regras `BR-*`, features, limites numéricos, recusas, requisitos não funcionais e opcionais | Todos |
| 4 | [user-stories.md](user-stories.md) | 140 histórias por épico, com critérios Dado/Quando/Então e status | Produto, desenvolvimento, QA |
| 5 | [flows.md](flows.md) | 15 seções com 16 diagramas Mermaid (estados, sequências e fluxos) | Todos |
| 6 | [use-cases-and-tests.md](use-cases-and-tests.md) | UC01–UC27 mapeados para regras, histórias e níveis de teste; cenários e resultados | QA, avaliador |
| 7 | [glossary.md](glossary.md) | Português → inglês dos termos de domínio e termos técnicos | Todos |
| 8 | [../delivery/progress-tracker.md](../delivery/progress-tracker.md) | Status de features, domínios, épicos, opcionais e entregáveis | Gestão, avaliador |

Telas e protótipos visuais ficam em `design/` (guia anotado com 25 telas em `design/index.html`).

## 2. Ordem de leitura sugerida

| Perfil | Caminho |
|---|---|
| Avaliador | `vision.md` → `flows.md` (diagramas 5, 6, 7, 8) → `use-cases-and-tests.md` → `progress-tracker.md` |
| Desenvolvimento | `requirements.md` → `requirements-index.md` → `user-stories.md` (épico do domínio) → `flows.md` |
| QA | `use-cases-and-tests.md` → `user-stories.md` (critérios de aceite) → `requirements-index.md` (limites e recusas) |
| Produto | `vision.md` → `user-stories.md` → `progress-tracker.md` |

## 3. Convenções de identificadores

| Prefixo | Significado | Exemplo | Onde está |
|---|---|---|---|
| `BR-<GRUPO>-NN` | Regra de negócio (business rule) | `BR-BID-07` | `requirements.md`, `requirements-index.md` |
| `F00` a `F13` | Feature | `F06` Motor de lances | `requirements.md` §3 |
| `UC01` a `UC27` | Caso de uso | `UC14` Prorrogação | `requirements.md` §5, `use-cases-and-tests.md` |
| `US-<ÉPICO>-NN` | História de usuário | `US-BID-15` | `user-stories.md` |
| `O1`, `O3`, `O5` | Itens opcionais (O2 descartado, O4 virou F12) | `O5` modo escuro | `requirements-index.md` §6 |
| `NFR-NN` | Requisito não funcional (local ao índice) | `NFR-04` | `requirements-index.md` §5 |

Grupos de regras: `USER`, `WALLET`, `LOT`, `BID`, `TIME`, `SETTLE`, `AUD`, `PRIV`, `EXT`, `RBAC`, `PERF`, `SEC`, `QA`.
Épicos de histórias: `AUTH`, `WAL`, `CAT`, `LOT`, `BID`, `RT`, `SET`, `AUD`, `SEC`, `I18N`, `QA`.

Identificadores de código, rotas, permissões, papéis e códigos de erro são em **inglês** (`bidder`, `auctioneer`, `bid.place`, `BID_BELOW_MINIMUM`). O texto da documentação é em português.

## 4. Legendas

**Status** (usado nos trackers e tabelas): ⬜ Not started · 🟡 In progress · ✅ Done · ⛔ Blocked · 🚫 Descartado.

**Prioridade das histórias** (MoSCoW): **Must** (obrigatório), **Should** (importante), **Could** (opcional).

**Níveis de teste:** Jest (back), Vitest (front), Playwright (E2E), Vídeo (demonstração gravada).

## 5. Como importar no Notion

### 5.1 Estrutura de pastas para páginas

| Arquivo ou pasta no repositório | Página no Notion |
|---|---|
| `docs/product/` | Página "Produto" (raiz desta documentação) |
| `docs/product/README.md` | Página inicial "Documentação de produto" |
| `docs/product/vision.md` | Subpágina "Visão do produto" |
| `docs/product/requirements.md` | Subpágina "Requisitos e regras de negócio" |
| `docs/product/requirements-index.md` | Subpágina "Índice de requisitos" |
| `docs/product/user-stories.md` | Subpágina "Histórias de usuário" |
| `docs/product/flows.md` | Subpágina "Fluxos e diagramas" |
| `docs/product/use-cases-and-tests.md` | Subpágina "Casos de uso e plano de testes" |
| `docs/product/glossary.md` | Subpágina "Glossário" |
| `docs/delivery/` | Página "Entrega" |
| `docs/delivery/progress-tracker.md` | Subpágina "Acompanhamento de progresso" |
| `docs/engineering/` | Página "Engenharia" (documentos em inglês) |

### 5.2 Passo a passo

1. Compacte a pasta `docs/` em um arquivo `.zip` (ou importe as pastas `docs/product` e `docs/delivery` separadamente).
2. No Notion, abra **Configurações → Importar** (ou **Import** no menu lateral) e escolha **Texto e Markdown**.
3. Selecione o `.zip`. O Notion cria uma página por arquivo `.md`, mantendo a hierarquia de pastas como subpáginas.
4. Confira os itens abaixo e ajuste manualmente se necessário.

### 5.3 O que conferir depois da importação

| Item | O que esperar | Se não ficar bom |
|---|---|---|
| Tabelas | Viram tabelas do Notion (bloco de tabela simples) | Converta em banco de dados com "Transformar em banco de dados" para filtrar por status |
| Listas de tarefas (`- [ ]`) | Viram caixas de seleção | — |
| Diagramas Mermaid | Importados como bloco de código com a linguagem `mermaid` | Mude a linguagem do bloco para **Mermaid** e use a visualização "Preview"; o Notion renderiza o diagrama |
| Links entre arquivos (`[texto](arquivo.md)`) | O Notion converte links relativos entre páginas importadas no mesmo zip | Se algum link ficar quebrado, substitua pelo link interno da página (`@` + nome) |
| Cabeçalhos | Viram títulos H1 a H3 e alimentam o índice da página | — |
| Identificadores `BR-*`, `US-*`, `UC*` | Texto simples, pesquisável | Use a busca do Notion pelo identificador |
| Emojis de status (⬜ 🟡 ✅ ⛔ 🚫) | Mantidos | — |

### 5.4 Dica: histórias e trackers como banco de dados

Para acompanhar status no Notion, transforme as tabelas de resumo de `user-stories.md` (uma por épico) e as de `progress-tracker.md` em bancos de dados. Mantenha as colunas **ID**, **Prioridade** e **Status** e adicione a propriedade **Responsável** se necessário. O repositório continua sendo a fonte da verdade do texto; o Notion serve para visualização, filtros e acompanhamento.

## 6. Como manter a documentação

1. **Regra nova ou alterada:** altere `requirements.md` (fonte detalhada), depois `requirements-index.md` e as histórias afetadas. Todo `BR-*` deve ter ao menos uma história.
2. **História implementada ou testada:** marque as caixas **Implementado / Testado / Validado** na própria história e atualize o status no `progress-tracker.md`.
3. **Teste validado:** preencha **Resultado**, **Evidência** e **Validado em** em `use-cases-and-tests.md`.
4. **Fluxo mudou:** atualize o diagrama correspondente em `flows.md` e a explicação.
5. **Em conflito:** vale `requirements.md` e o código de `packages/shared`.
6. **Idioma:** produto em português; engenharia em inglês; identificadores de código sempre em inglês.
