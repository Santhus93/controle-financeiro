# Histórico, dívidas e próximos passos

Leia este arquivo quando a tarefa envolver versões, dívidas técnicas ou planejamento.

## Versões

| Versão | Entrega |
|---|---|
| V1 | Leitor do CSV Nubank, cards, gráficos, tabela |
| V1.1 | Login Firebase |
| V1.2 | Faturas e lançamentos no Firestore |
| V1.3 | Regras de categoria na nuvem, painel de não categorizados |
| V1.4 | Ranking de estabelecimentos, projeção de parcelas, mês pelo vencimento |
| V2 | Histórico do cartão e comparativo mensal |
| V2.1 | GitHub Pages + PWA |
| V2.2 / V2.3 | Importação OFX e duplicidade entre formatos |
| V3 | Orçamento por categoria |
| V3.1 | Carregamento sob demanda e layout no celular |
| V3.2 | Acentos no OFX, encargos e saldo anterior |
| V3.3 | Correção de estouro de largura no iPhone |
| V4 | Meu mês, contas fixas e receitas |
| V4.1 | Avisos, janelas próprias, navegação inferior, modo escuro, esqueleto |
| V4.2 | Histórico do mês completo e previsão |
| V4.3 | Gastos avulsos fora do cartão |
| Refatoração | CSS em `src/styles` por funcionalidade; Dashboard dividido em hooks e abas (lotes 1–3) |
| V5.0 | Cadastro, Google, recuperação de senha, verificação de e-mail |
| V5.1 | Espaços (Pessoal x Espaços compartilhados, `spaces/{spaceId}`, seletor e renomeação) |
| V5.2 | Convites por e-mail e gestão de membros |
| V5.3 | Permissões refletidas na interface e autoria de criação nos espaços |
| V6.0 | Divisão de gastos avulsos, acertos entre membros (A receber / A pagar), status Pendente / Parcial / Pago, trava do gasto após o primeiro acerto e regras específicas de `settlements` |
| V6.1 | Central A Receber (cobranças manuais e a partir do lançamento do cartão, recebimentos parciais) e regras específicas de `receivables`/`receivablePayments` |
| Identidade visual | Troca para o tema "Verde Cofre" |

Versão atual: **6.1.0** (`package.json`).

Observação: a V5.0 entrou no commit `60130ae`, que ficou com a mensagem do lote 3.

## Dívidas técnicas

- **Chunks acima de 500 kB:** Firestore no `Dashboard` (~570 kB) e Recharts no `CategoricalChart` (~305 kB).
- **Carga inicial** ainda no `Dashboard.tsx` (~340 linhas). Próximo passo: `useDashboardData`.
- **`resetFilters` via ref** no Dashboard, para evitar dependência circular entre `useInvoices` e `useTransactionFilters`.
- **Classes sem regra no CSS:** `chart-panel`, `table-panel`, `history-chart`, `history-categories`,
  `history-recurring`, `muted-zero`, `cashflow-table`. Não quebram nada.
- **Modo escuro:** podem existir pontos claros demais.
- **Regras de categoria antigas** gravadas com acento quebrado (chave com "cra dito"). Excluir pelo painel de regras.
- **Google no PWA do iPhone** pode falhar no redirecionamento.

## Próximos passos

1. **V6.2 — Simulador de investimentos** (juros compostos e dividendos).
2. **V6.3 — Exportação Excel/CSV**.
3. **V7.0 — Metas de economia e alertas automáticos**.

Pendências técnicas: extrair a carga inicial para `useDashboardData` e cobrir `monthPlan.ts`, `ofxParser.ts` e duplicidade com testes.
