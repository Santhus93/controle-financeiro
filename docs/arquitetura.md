# Arquitetura

Leia este arquivo quando a tarefa mexer em estrutura de pastas, hooks, componentes, CSS, autenticação ou regras de cálculo.

## Ambiente

| Item | Detalhe |
|---|---|
| Trabalho | `C:\Projetos\controle-financeiro` |
| Casa | `D:\Projetos\controle-financeiro` (Git em `C:\Program Files\Git\cmd`) |
| Publicado | `https://santhus93.github.io/controle-financeiro/` |
| Repositório | `https://github.com/Santhus93/controle-financeiro` (público) |
| Build | `vite.config.ts` usa `base: '/controle-financeiro/'` no build e `/` no dev |
| Deploy | `.github/workflows/deploy.yml`, a cada push na `main`; variáveis em *secrets* do Actions |
| PWA | `public/manifest.webmanifest`, `public/sw.js` (cache `minha-fatura-v2`), `public/icons/` |
| Finais de linha | `.gitattributes` com `* text=auto` |

Variáveis do `.env.local` (fora do Git):

```text
VITE_FIREBASE_API_KEY
VITE_FIREBASE_AUTH_DOMAIN
VITE_FIREBASE_PROJECT_ID
VITE_FIREBASE_STORAGE_BUCKET
VITE_FIREBASE_MESSAGING_SENDER_ID
VITE_FIREBASE_APP_ID
```

## Estrutura

```text
src/
├── main.tsx                 aplica o tema antes da 1ª pintura; UiProvider > AuthProvider > App;
│                            registra o service worker em produção
├── App.tsx                  Login ou Dashboard (Dashboard em lazy)
├── Dashboard.tsx            carga inicial do Firestore em [user] com flag cancelled,
│                            migração de regras do localStorage, previsão e composição das abas
├── App.css                  só @import dos arquivos de src/styles
├── index.css                reset/base + @import do Google Fonts (precisa ser a 1ª regra)
│
├── firebase/
│   ├── app.ts               initializeApp + Auth (carregado já no login)
│   ├── firebase.ts          Firestore (db)
│   └── paths.ts             userRoot(uid) → users/{uid}
│
├── contexts/
│   ├── AuthContext.tsx      sessão; refreshUser() após reload do usuário
│   └── UiContext.tsx        toast(), confirm({ title, message, confirmLabel, cancelLabel, danger }),
│                            tema claro/escuro salvo no localStorage
│
├── hooks/                   recebem uid/toast/confirm por parâmetro (sem useUi dentro)
│   ├── useTransactionFilters.ts  busca, filtros, categorias, resetFilters
│   ├── useBudget.ts              orçamento
│   ├── useFinance.ts             contas fixas, pagamentos, receitas, avulsos,
│   │                             acertos e cobranças a receber
│   ├── useInvoiceHistory.ts      allInvoices (invalidação e carga sob demanda)
│   ├── useRules.ts               regras de categoria
│   ├── useInvoices.ts            faturas, importação, seleção, exclusão
│   ├── useExport.ts              preparação da exportação: período, carga, progresso e cancelamento
│   └── useCategorization.ts      categoria por estabelecimento, reaplicar regras
│
├── components/dashboard/
│   ├── DashboardHeader.tsx, ViewTabs.tsx
│   ├── MonthTab.tsx, InvoiceTab.tsx, BillsTab.tsx, HistoryTab.tsx, InvestTab.tsx
│   ├── ExportDialog.tsx          diálogo de exportação (sem download no Lote 2)
│   └── EmailVerificationBanner.tsx
│
├── components/
│   ├── Login.tsx            Entrar | Criar conta | Esqueci minha senha + Google
│   ├── MonthOverview.tsx    Meu mês: resumo, previsão, vencimentos, receitas;
│   │                        exibe o ExpensesPanel via children
│   ├── ExpensesPanel.tsx, SplitEditor.tsx (divisão de gastos), SettlementsPanel.tsx,
│   │                        ReceivablesPanel.tsx, CardReceivableForm.tsx, BillsManager.tsx,
│   │                        CashflowHistory.tsx, HistoryView.tsx
│   ├── FileUpload.tsx, SummaryCards.tsx, BudgetPanel.tsx, UncategorizedPanel.tsx
│   ├── CategoryChart.tsx, SpendingChart.tsx, TopMerchants.tsx, Installments.tsx
│   ├── TransactionsTable.tsx, CategoryRules.tsx, Skeleton.tsx
│
├── services/
│   ├── authService.ts           login, signUp, resetPassword, signInWithGoogle,
│   │                            resendVerification, reloadUser; languageCode pt-BR
│   ├── importService.ts         escolhe o leitor pela extensão; conferência com o saldo
│   ├── ofxParser.ts, csvParser.ts, transactionClassifier.ts, categoryEngine.ts
│   ├── firestoreService.ts, categoryRulesService.ts, budgetService.ts, financeService.ts
│   ├── settlementsService.ts, receivablesService.ts
│   ├── authorship.ts        serverTimestamp() para createdBy/createdAt
│
├── styles/
│   ├── base.css, layout.css, feedback.css, login.css
│   ├── invoices.css, budget.css, month.css, history.css, invest.css
│   ├── responsive.css (media queries por breakpoint), theme-dark.css (por último)
│
├── types/      Transaction.ts, Invoice.ts, Finance.ts, Author.ts, Space.ts, Receivable.ts,
│               Export.ts
└── utils/      currency.ts, dates.ts, invoiceReference.ts, monthPlan.ts,
                scopePermissions.ts (+ test), authorship.ts (+ test),
                split.ts (+ test), receivables.ts (+ test), errors.ts (+ test),
                authErrors.ts (+ test), investmentSimulator.ts (+ test),
                exportModel.ts (+ test), exportLoader.ts (+ test)
```

Gráficos (`CategoryChart`, `SpendingChart`, `HistoryView`, `CashflowHistory`) e a aba `InvestTab`
são carregados com `lazy()`.

## Autenticação

- Provedores: **e-mail/senha** e **Google**.
- Google: pop-up no navegador; redirecionamento no PWA instalado ou se o pop-up for bloqueado.
  No iPhone instalado, o redirecionamento pode falhar (Safari bloqueia armazenamento entre domínios).
- Usuário com e-mail **não verificado** usa o próprio espaço normalmente e vê a faixa "Confirme seu e-mail".
  A verificação será exigida **só para aceitar convites** (V5.2).
- "Esqueci minha senha" mostra sempre a mesma mensagem, sem revelar se o e-mail existe.
- Entrar com Google num e-mail que já tem senha **não verificada** faz o Firebase remover a senha.
  Confirmar o e-mail antes evita isso.

## Permissões de escopo (interface)

- `utils/scopePermissions.ts` deriva `activeRole`, `canEdit`, `canManageMembers` e `isShared`
  do escopo ativo em um único lugar; o `Dashboard` calcula uma vez com `useMemo`.
- **Dono** é definido só por `space.ownerUid === uid`. `roles[uid] = 'owner'` sem esse vínculo
  cai em Leitor. Papel ausente também cai em Leitor.
- Pessoal: edita tudo, sem gestão de membros. Dono: edita e gerencia membros. Editor: edita, sem
  gerenciar membros. Leitor: somente consulta (faixa `.reader-banner` no topo do conteúdo).
- Componentes reutilizáveis recebem `canEdit?: boolean` (padrão `true`) e escondem apenas os
  controles de escrita; dados, cálculos e navegação continuam visíveis.
- A segurança real continua nas regras do Firestore; a interface não substitui as regras.

## Autoria (V5.3 — em andamento)

- `types/Author.ts`: `Actor` (usuário autenticado), `CreatedBy` (autor gravado) e `Authorship`
  (`createdBy?` + `createdAt?`, ambos opcionais para documentos antigos).
- `Bill`, `BillPayment`, `Income`, `Expense` e `InvoiceSummary` estendem `Authorship`.
  `NewBill`/`NewIncome`/`NewExpense` omitem esses campos: o formulário não escolhe autoria.
- `Dashboard` monta um único `Actor` com `useMemo` a partir de `user`; **no Pessoal é `undefined`**,
  então nada de autoria é gravado. Espaços usam o usuário autenticado, nunca `memberInfo`.
- `hooks/useFinance` repassa o Actor só para criação/edição de conta, receita, gasto e marcação de
  pagamento; exclusões e "desfazer pagamento" não recebem Actor.
- `hooks/useInvoices` repassa o Actor para `saveInvoice`.
- Criação grava `createdBy` + `createdAt` (`serverTimestamp()`); edição usa `setDoc` com
  `{ merge: true }` sem campos de autoria, preservando a original. `unmarkBillPaid`, exclusões e
  leituras continuam iguais.
- Marcar de novo uma conta como paga recria `billPayments/{mes}_{billId}` e a autoria passa a ser
  de quem fez a marcação mais recente; `paidAt` continua existindo.
- A fatura tem **um autor no documento da fatura**; as transações não recebem `createdBy`.
  Em `alreadyExisted` a autoria existente não muda; na substituição, a nova fatura recebe o autor
  de quem substituiu.
- Helpers puros (`utils/authorship.ts`): normalização, leitura tolerante (Timestamp → Date),
  retorno otimista e preservação na lista local. `services/authorship.ts` só cuida do
  `serverTimestamp()`. Nenhum campo é gravado com `undefined`.
- Exibição (Lote 3): `formatAuthorLabel` devolve nome, senão e-mail, senão `null`.
  Com `isShared` e autoria presente:
  - **“Lançado por …”** em gastos avulsos (`ExpensesPanel`), contas fixas e receitas
    (`BillsManager` e `MonthOverview`, nos vencimentos e nas entradas do mês);
  - **“Pago por …”** no vencimento da conta, quando o `BillPayment` do mês tem autoria
    (não substitui o autor da conta);
  - **“Importada por …”** uma única vez na área da fatura (`InvoiceTab`), a partir do
    documento da fatura.
  No Pessoal, em documentos antigos e nas transações individuais nada é exibido.
  Classe única `.authorship-label` em `styles/month.css` (fonte pequena, cor muted,
  `overflow-wrap: anywhere`).

## Divisão de gastos avulsos (V6.0 — Lote 1)

- Só **Gastos Avulsos** de **Espaços compartilhados** podem ser divididos. Faturas, transações de
  OFX/CSV, contas fixas, receitas e o espaço Pessoal ficam fora.
- `types/Finance.ts`: `ExpenseSplit { paidByUid, shares }` e
  `ExpenseShare { uid, name?, email?, amount }`; `Expense.split?` é opcional, então documentos
  antigos continuam válidos. `name`/`email` são instantâneos visuais; a validação é sempre por
  `uid ∈ memberUids`.
- **`Expense.amount` continua sendo a única fonte do total.** A divisão é metadado: um gasto de
  R$ 300 dividido em 150/100/50 continua valendo R$ 300 no Meu mês, na previsão e no Histórico.
  Nenhum `Expense`, `Income` ou `Transaction` extra é criado por participante.
- `Dashboard` monta `SpaceMember[]` somente em espaço compartilhado, a partir de
  `space.memberUids` (ordem preservada) e `memberInfo`; para o próprio usuário usa também
  `user.displayName`/`user.email`. No Pessoal a lista é vazia e a divisão não aparece.
- `utils/split.ts` (puro): `toCents`, `fromCents`, `splitEvenly`, `validateExpenseSplit` e
  `splitMemberLabel`. A divisão igual trabalha em centavos e distribui o resto um centavo por vez
  aos primeiros membros da ordem recebida.
- `components/SplitEditor.tsx` aparece no formulário apenas com
  `isShared && canEdit && members.length >= 2`. Ativar seleciona todos os membros, define o
  pagador (`currentUid`, se membro) e divide igualmente. Alterar participantes recalcula; edição
  manual muda só aquele valor. O componente não salva sozinho.
- `financeService.saveExpense` recebe os `memberUids` permitidos e **revalida** a divisão antes de
  gravar: total > 0, pagador e participantes membros, pagador participante, ≥ 2 pessoas, sem uid
  repetido, cada parte > 0 e soma em centavos igual ao total. `listExpenses` lê `split` com
  tolerância: campo inválido vira gasto sem divisão, sem derrubar a carga.
- Ao editar, remover a divisão grava `deleteField()` em `split`; a autoria original é preservada
  pelo `merge`. A lista mostra “Dividido entre N pessoas · Pago por …” sem substituir descrição,
  categoria, método nem “Lançado por”.
- **Acertos e liquidação (V6.0 — Lote 2)**:
  - `types/Settlement.ts`: `Settlement { id, expenseId, fromUid, toUid, amount, ...Authorship }`.
    Não persiste month, status nem saldos: tudo é sempre derivado.
  - `Settlement` **não é receita, despesa nem transação**: não entra no Meu mês, na previsão, na sobra
    nem no Histórico. `Expense.amount` continua sendo a única fonte do valor do gasto.
  - Cálculos derivados em `utils/split.ts`: `splitStatus`, `shareBalances`, `receivablesFor`, `payablesFor`,
    `remainingForShare`. Trabalham sempre em centavos e filtram estritamente por `toUid === split.paidByUid`.
  - **Trava de Expense**: gasto com ao menos um acerto bloqueia alteração de valor, data e participantes/valores
    da divisão, além de bloquear exclusão do gasto. Descrição, categoria e método continuam editáveis.
    A trava é validada na interface e no serviço (`financeService`).
  - `components/SettlementsPanel.tsx`: exibido no Meu mês em espaços compartilhados com resumo
    ("A receber" e "A pagar"), listagem por gasto, formulário de acerto inline e histórico com opção
    de desfazer (Dono/Editor). Leitor tem visão somente leitura.
- `firestore.rules` (Lote 3): `settlements` saiu da permissão genérica de subcoleções e ganhou regra
  própria — Dono/Editor criam e excluem, Leitor só lê, atualização é sempre negada. A criação valida
  campos, uids membros, `fromUid != toUid`, `toUid == split.paidByUid` e autoria
  (`createdBy.uid`, `createdAt`, `updatedAt`). Teto acumulado e presença em `split.shares` continuam
  no serviço.

## Central A Receber (V6.1 — Lotes 1 a 3)

- `types/Receivable.ts`: `Receivable` (`contact: { name, email?, phone? }`, `amount`, `dueDate?`,
  `notes?`, `source` e `...Authorship`) e `ReceivablePayment` (`receivableId`, `amount`,
  `paymentDate`, `notes?` e `...Authorship`). O contato é um **snapshot**, não um usuário e não
  existe coleção de contatos.
- `source` é `{ type: 'manual' }` nas cobranças criadas no painel e
  `{ type: 'card_transaction', invoiceId, transactionId }` nas criadas a partir do cartão.
  A origem não muda depois da criação e a edição preserva o valor gravado.
- **Nada é persistido como saldo:** `utils/receivables.ts` deriva `due`, `received`, `pending` e
  `status` em centavos. `pending = max(amount − recebido, 0)`; o status segue a prioridade
  pago > atrasado > parcial > pendente. Sem `dueDate` nunca fica atrasado; pagamento de outra
  cobrança ou órfão não entra nos totais.
- `services/receivablesService.ts`: leitura tolerante (Timestamp → Date, campos opcionais),
  ordenação determinística, validação de valor/data, autoria só na criação e recebimento limitado
  ao pendente. `ReceivablePayment` é **imutável**: corrigir é desfazer e registrar de novo.
  Excluir cobrança com recebimentos é bloqueado.
- `components/ReceivablesPanel.tsx` aparece no Meu mês depois do `SettlementsPanel`, no Pessoal e
  nos Espaços. Mostra o resumo (devido/recebido/pendente), formulário manual, recebimentos
  parciais e histórico com Desfazer. Leitor vê tudo sem controles de escrita.
- **Cobrança do cartão (Lote 2):** `TransactionsTable` mostra “A cobrar” apenas em `purchase`,
  `installment` e `pix_credit` com valor positivo (Dono/Editor). O formulário
  (`CardReceivableForm`) usa `transaction.title` como descrição e permite valor **parcial**, de
  0 até o valor da transação. Uma transação aceita **uma única** cobrança, identificada por
  `invoiceId + transactionId`; o serviço revalida a elegibilidade, o vínculo, o valor e a
  duplicidade. A Transaction não é alterada e a cobrança pode ser excluída normalmente (bloqueada
  se houver recebimentos).
- **Parcelamento:** a cobrança vale somente para a parcela presente na fatura
  (`transaction.amount`). Nenhuma cobrança futura de 3/6, 4/6 etc. é criada automaticamente.
- **Sem double counting:** `Receivable` e `ReceivablePayment` não são receita, despesa nem
  transação. Não entram em `FinanceData`, `computeMonthSummary`, `computeForecast`, Histórico,
  orçamento ou sobra, e não alteram o cartão. Recebimento não cria `Income`. “Ver cobrança”
  navega para o Meu mês e destaca o cartão correspondente em `ReceivablesPanel`.
- **Regras no Firestore (Lote 3):** em `spaces/{spaceId}`, `receivables` e `receivablePayments`
  saíram da permissão genérica de subcoleções e ganharam matches próprios: membros leem,
  Dono/Editor escrevem, `source`/autoria são imutáveis na edição e o pagamento não aceita update.
  O Pessoal continua protegido pelo ownership de `users/{uid}`. As invariantes de negócio (teto do
  recebimento, uma cobrança por `invoiceId + transactionId`, exclusão só sem recebimentos) seguem
  no serviço; ver `docs/firestore.md`.

## Simulador de investimentos (V6.2)

- Aba **Investir** (`components/dashboard/InvestTab.tsx`, carregada com `lazy()` a partir do
  `Dashboard`). Não lê nem grava no Firestore e não altera faturas, contas, receitas, gastos,
  orçamento ou sobra. A única persistência são os parâmetros no `localStorage`, na chave
  `controle-financeiro:simulator:{uid}` (JSON inválido volta ao padrão).
- Motor puro em `utils/investmentSimulator.ts`. `monthlyRate` e `dividendYield` são **percentuais
  ao mês** (0,8 = 0,8%). Em cada mês:
  `dividendos = saldo inicial × dividendYield / 100`;
  `valorização = saldo inicial × (monthlyRate − dividendYield) / 100`;
  com reinvestimento o dividendo entra no patrimônio; sem reinvestimento vira caixa;
  o aporte mensal entra no fim do mês. O inicial conta como investido no mês 0.
- Ganhos = patrimônio final + dividendos em caixa − total investido. Com reinvestimento os
  dividendos não são contados duas vezes (caixa fica zero).
- `sanitizeParams` limita anos a 1–40, valores monetários a 0–1e12, rentabilidade a −100%–100% e
  dividend yield a 0%–100%; NaN/Infinity viram padrão e o patrimônio nunca fica negativo.
- Dividend yield acima da rentabilidade gera valorização negativa: a interface avisa, mas **não**
  corrige as taxas informadas.
- Meta de renda passiva: `requiredCapital = renda / (yield / 100)` (null com yield ≤ 0);
  `monthsToGoal` devolve o primeiro mês em que a renda mensal atinge a meta; `requiredMonthly` usa
  busca binária e devolve null quando a meta é inválida ou inalcançável no prazo.
- Gráfico em Recharts com visão anual (último mês de cada ano) ou mensal; tabela de evolução e
  três cenários editáveis (Conservador/Moderado/Otimista) que compartilham inicial, aporte, prazo e
  reinvestimento.
- **“Usar minha sobra média”** só funciona no escopo Pessoal com dados carregados. Reutiliza
  `monthsWithData` + `computeMonthSummary`, exclui meses futuros e considera apenas meses com
  receita > 0. Não dispara nova consulta ao Firestore; em espaço compartilhado ou com média ≤ 0 o
  botão fica desabilitado e explica o motivo.

## Exportação financeira (V6.3 — Lotes 1 e 2)

- `types/Export.ts` define `ExportData`, `ExportModel`, opções e as linhas tipadas de cada conjunto;
  `utils/exportModel.ts` contém o modelo puro. Nada aqui consulta ou grava no Firestore, gera
  arquivo ou escolhe o escopo: o Dashboard entrega os dados já isolados.
- `ExportData` recebe `invoices`, `savedInvoices`, `bills`, `billPayments`, `incomes`, `expenses`,
  `settlements`, `receivables`, `receivablePayments` e `members` do escopo ativo.
- `buildExportModel(data, startMonth, endMonth, options?)` devolve `Resumo`, `Faturas`,
  `Transacoes`, `ContasFixas`, `PagamentosContas`, `Receitas`, `GastosAvulsos`, `Divisoes`,
  `Acertos`, `AReceber`, `Recebimentos`, `Metadados` e `warnings`. Os cabeçalhos são fixos em
  `EXPORT_COLUMNS`, em snake_case sem acentos; valores monetários são `number` e não há formatação
  de moeda.
- `validateExportPeriod` e `monthsInPeriod` aceitam `AAAA-MM`, período inclusivo, no máximo 36
  meses, sem depender de timezone. O `Resumo` gera uma linha por mês, inclusive meses zerados, e
  usa `computeMonthSummary` (sem outra fórmula de sobra). Acertos, cobranças e recebimentos não
  entram nos totais financeiros.
- Competências: faturas por `referenceMonth`; transações pela fatura-mãe; gastos por `date`;
  pagamentos de contas por `month`; receitas e contas fixas por definição (sem expansão mensal);
  acertos pela data do `Expense` vinculado; cobranças por `dueDate`, senão `createdAt`, e sem
  data ficam no grupo “Data não informada”; recebimentos por `paymentDate`.
- Referências locais (`GA-001`, `CR-001`) são estáveis dentro da exportação e substituem IDs
  internos. Não são exportados UID, IDs de documento, caminhos do Firestore, credenciais nem
  configuração do Firebase. Autoria usa apenas `createdBy.name`/`createdBy.email`.
- **Sem double counting:** `Expense.amount` continua sendo o total e `shares` são apenas alocação;
  `Settlement` não é receita nem despesa; `Receivable`/`ReceivablePayment` não são receita, não
  criam `Income` e não alteram a sobra; pagamentos e saldo anterior do cartão não são gasto.
- Acertos sem `Expense` são omitidos com aviso em `warnings`; recebimentos sem cobrança vinculada
  também geram aviso. O Lote 1 não fecha a V6.3 nem implementa download.
- **Lote 2 (interface e carga):** `hooks/useExport.ts` orquestra a preparação e
  `components/dashboard/ExportDialog.tsx` concentra a interface. O botão “Exportar” fica no
  `DashboardHeader` e aparece para todos os papéis, inclusive Leitor; não depende de `canEdit`.
- O diálogo abre com o mês atual e os 11 anteriores, calculados com datas locais, e permite período
  inclusivo de até 36 meses, formato `Excel (.xlsx)` ou `CSV (.zip)` e a lista dos 11 grupos. Depois
  de preparar, mostra contagem por grupo, total de linhas, período, formato e avisos do modelo.
- `utils/exportLoader.ts` filtra faturas por `referenceMonth`, carrega as faturas selecionadas com
  `loadInvoice` em no máximo **3 concorrências** e reporta progresso apenas por operações
  concluídas. Cancelamento usa `AbortSignal` + geração; respostas tardias são ignoradas e erro de
  qualquer fatura impede modelo parcial.
- A exportação **não reutiliza `allInvoices`**: recarrega sob demanda as faturas do período e não
  altera lista, seleção, filtros, aba ou estado de `useInvoices`. Apenas `buildExportModel` monta os
  dados; não há recálculo financeiro paralelo.
- O escopo é capturado no início da preparação. `Dashboard` usa `key={root}` no diálogo e o hook
  mantém token de geração; trocar de escopo cancela a carga e limpa progresso/modelo/erro.
  O progresso de carga é limitado a 99% até `buildExportModel` concluir.
- O Lote 2 **não gera nem baixa arquivo**. O download fica para o Lote 3; a interface apenas informa
  essa pendência. Estilos do botão, diálogo, progresso e resumo ficam em `styles/layout.css` e
  `styles/responsive.css`.

## Segurança em camadas (V6.0 — Lote 3)

| Camada | Garante | Não garante |
|---|---|---|
| Interface (`scopePermissions`, `canEdit`, painéis) | esconde controles de escrita do Leitor e aplica a trava do gasto | nada contra um cliente alterado |
| Serviço (`financeService`, `settlementsService`, `utils/split.ts`) | divisão válida, soma das partes, participante na divisão, teto do acerto, trava de Expense | nada contra escrita direta no Firestore |
| Firestore Rules | Pessoal isolado por uid; papéis dos espaços; `settlements` só Dono/Editor, formato e autoria validados, update negado; `receivables`/`receivablePayments` só Dono/Editor, formato de `source` e autoria validados, `source`/autoria imutáveis e pagamento sem update | somar coleção, presença de `fromUid` em `split.shares`, teto do recebimento, unicidade `invoiceId + transactionId`, exclusão com recebimentos, consistência transacional |

## Regras de negócio

**Tipos de lançamento** (`transactionClassifier.ts`):
- `payment`: pagamento da fatura;
- `refund`: estorno, reembolso, cancelamento;
- `other`: saldo trazido da fatura anterior. **Não entra** em gastos, gráficos nem orçamento;
- `pix_credit`, `installment` ("x/y" na descrição), `purchase`.
- **Gasto** = `purchase`, `installment` e `pix_credit` com valor positivo.

**Importação:**
- OFX: tenta UTF-8 estrito e, se falhar, Windows-1252; `repairMojibake()` corrige "CrÃ©dito". Não usa `FITID` como id.
- Conferência: soma de tudo exceto pagamentos = `LEDGERBAL` do banco.
- Duplicidade: assinatura SHA-256 de `data | descrição | valor`; e, se uma fatura do mesmo mês ou mesmo total
  tiver **90% ou mais dos lançamentos com o mesmo valor**, o app pergunta se substitui (cobre CSV × OFX).

**Categorias:** regra do usuário → regras padrão → "Não categorizado". Juros, multa, IOF e saldo anterior → "Financeiro".
Mudar a categoria de um lançamento muda todos do mesmo estabelecimento (`merchantKey`) e salva a regra.

**Mês:**
- Cartão no mês = `totalExpenses − totalRefunds` das faturas que vencem no mês.
- Conta variável usa o estimado até ser paga; depois, o valor pago.
- Vencimento dia 31 cai no último dia do mês. Status: paga, atrasada, vence em breve (até 5 dias), a vencer.
- **Previsão** do mês seguinte: cartão = parcelas já compradas + média à vista das 3 últimas faturas
  (ou o valor real, se a fatura já foi importada); avulsos = maior entre o lançado e a média dos 3 meses anteriores.
- Orçamento: verde até 80%, amarelo 80–100%, vermelho acima de 100%.

## CSS: exceções de cascata (não mover)

- `@media` de `.summary-grid` (1000/760/480) ficam em `invoices.css`: `.month-kpis` vem depois e precisa vencer.
- `.panel` @480 fica em `invoices.css`, depois de `.uncat-done`, `.bills-rule`, `.history-empty` e `.month-nav`.
- Esqueleto usa `.summary-grid.skeleton-grid` para manter `margin-bottom: 18px`.

## Testes

`npm test` (Vitest): 13 arquivos em `src/utils/` (incluindo `settlements.test.ts`,
`receivables.test.ts` e `investmentSimulator.test.ts`) — caminhos e escopo salvo
(`spaces.test.ts`), convites (`invites.test.ts`), permissões de escopo
(`scopePermissions.test.ts`), erros (`errors.test.ts`), autenticação (`authErrors.test.ts`),
autoria (`authorship.test.ts`), nome de exibição (`displayName.test.ts`), divisão de gastos
(`split.test.ts`), simulador de investimentos (`investmentSimulator.test.ts`), modelo de
exportação (`exportModel.test.ts`) e carga/cancelamento da exportação (`exportLoader.test.ts`).
