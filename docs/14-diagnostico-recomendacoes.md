# 14. Diagnóstico Arquitetural e Recomendações

[← Segurança e governança](13-seguranca-governanca.md) · [Índice](README.md) · Próximo: [Glossário →](15-glossario.md)

Avaliação crítica do estado em **dezembro de 2026**, depois da revisão geral (PR #28) e do estorno automático (PR #29). Escalas: **criticidade** e **impacto** (Alta, Média, Baixa); **esforço** (P = até 1 dia, M = alguns dias, G = semanas); **prioridade** (P1 fazer já, P2 próximo ciclo, P3 quando houver espaço).

## 14.1 Pontos fortes (manter)

- Regras de negócio isoladas em funções puras e bem testadas (123 testes, sem dependências).
- Migrações aditivas e versionadas, com teste de conversão: seguro para clientes em produção.
- Privacidade por desenho: comprovante no celular, hash no servidor, saúde com consentimento, exportação e exclusão.
- Idempotência nos pagamentos (liberação única, estorno único, chave de idempotência no Mercado Pago).
- Custo de infraestrutura zero e operação simples (deploy por merge).

## 14.2 Pontos de melhoria

### Débitos técnicos e fragilidades

| ID | Ponto | Criticidade | Impacto | Esforço | Prioridade |
|---|---|---|---|---|---|
| D-01 | **Sem testes automatizados de tela.** O erro que travava o cadastro pelo convite (corrigido em dez/2026) passou por todos os testes de servidor | Alta | Alto | M | **P1** |
| D-02 | Os testes rodam sozinhos no pull request desde 26/12/2026, mas uma falha **ainda não bloqueia o merge**, que publica direto | Média | Alto | P | **P1** |
| D-03 | `src/api.js` (~2.300 linhas) concentra todas as rotas com `if` encadeados; risco de ordem errada e de esquecer `personalLogado()` | Média | Médio | G | P2 |
| D-04 | `public/js/painel.js` (~3.000 linhas) com estado global e redesenho total; difícil de manter | Média | Médio | G | P2 |
| D-05 | ~~Sem ambiente de homologação/preview com banco próprio~~ **Resolvido em 14/12/2026**: prévia por pull request com D1 de testes | — | — | — | Feito |
| D-06 | Sem chaves estrangeiras; exclusões dependem de listas no código (risco ao criar tabela nova) | Média | Médio | P | P2 |
| D-07 | Fuso fixo UTC−3 em `hojeBR()` | Baixa | Baixo | P | P3 (correto hoje; só muda se voltar o horário de verão) |
| D-08 | `valor_padrao`/`dia_padrao` sem uso | Baixa | Baixo | P | P3 |
| D-09 | `LEIAME.md` citado em `leitor-ui.js` não existe | Baixa | Baixo | P | P3 |

### Segurança e operação

| ID | Ponto | Criticidade | Impacto | Esforço | Prioridade |
|---|---|---|---|---|---|
| D-10 | Sem limite de tentativas em login, recuperação e admin (S-01) | Média | Alto | P | **P1** |
| D-11 | Sem alertas ativos (só logs); falha de cópia ou de webhook só é vista entrando no admin | Média | Médio | M | P2 |
| D-12 | Ações da administração sem auditoria (S-03) | Média | Médio | P | P2 |
| D-13 | Cópia de segurança limitada a 24 MB no KV (fotos já fora); crescimento de alunos e propostas pode chegar lá | Baixa | Alto | M | P3 (monitorar tamanho no admin) |
| D-14 | Sessões expiradas não são apagadas (S-02) | Baixa | Baixo | P | P3 |
| D-15 | Sem timeout explícito nas chamadas ao Mercado Pago | Baixa | Médio | P | P3 |
| D-16 | Cabeçalhos de segurança (CSP, HSTS) ausentes (S-05) | Baixa | Médio | P | P3 |

### Requisitos e regras

| ID | Ponto | Criticidade | Impacto | Esforço | Prioridade |
|---|---|---|---|---|---|
| D-17 | **Resolvido (23/12/2026):** página de vendas para o personal em `/` (F27) | — | — | — | — |
| D-18 | Exclusão após 90 dias sem acesso só no texto | Baixa | Baixo | P | decisão registrada: não fazer |
| D-19 | IA sem filtro automático de palavras proibidas na saída | Baixa | Baixo | P | P3 |
| D-20 | Desempenho do painel com centenas de alunos não medido | Baixa | Médio | P | P3 |
| D-21 | Agenda só semanal fixa (sem aulas avulsas/remarcações) | Baixa | Médio | G | P3 [V] |

### Oportunidades de reutilização

- `noFiltro()`, `textoLembrete()` e o cálculo do "Verificar hoje" podem ir para um módulo puro compartilhado e ganhar testes (reduz D-01).
- O padrão "regras em `public/js/` importadas pelo servidor" (agenda, aniversário, proposta, extração) pode ser estendido às regras de exibição do painel.
- `avisoNoFormulario()` e `mostrarErro()` resolvem erros sem perder dados e podem virar componentes em `comum.js` para todas as telas.

## 14.3 Arquitetura recomendada (TO-BE)

Evolução incremental, sem reescrever o produto:

```mermaid
flowchart LR
  subgraph CI["GitHub"]
    pr["Pull request"] --> acoes["Actions: npm test + Playwright"]
    acoes --> preview["Preview Cloudflare<br/>D1 de homologação"]
  end
  preview -- aprovado --> main["merge na main"] --> prod["Worker de produção"]
  subgraph Worker
    router["Roteador por tabela<br/>rotas/*.js por domínio"] --> mw["Middleware: sessão, plano,<br/>rate limit, auditoria"]
    mw --> servicos["Serviços por domínio<br/>alunos, financeiro, agenda, assinatura"]
    servicos --> lib["lib/ (regras puras)"]
  end
  prod --- d1[("D1")] & kv[("KV")] & r2[("R2: cópias e fotos")]
  prod -- alertas --> canal["E-mail/Slack/WhatsApp<br/>falha de cópia, webhook, erros"]
```

| Aspecto | AS-IS | TO-BE |
|---|---|---|
| Qualidade | testes de servidor e da documentação, no pull request | CI no PR com testes de servidor e de tela (convite, painel, página do aluno) |
| Ambientes | local + prévia por PR (D1 próprio) + produção | local + preview por PR (D1 próprio) + produção |
| Roteamento | `if` encadeados em um arquivo | tabela de rotas por domínio com middleware de sessão/plano |
| Segurança | sem rate limit; sem auditoria de admin | rate limit (WAF ou D1) e auditoria |
| Interface | um módulo grande com estado global | telas por arquivo, regras de exibição em módulos testáveis |
| Armazenamento | fotos no D1; cópias no KV (24 MB) | fotos e cópias no R2 (sem limite prático) |
| Observabilidade | logs | logs + alertas ativos |

## 14.4 Recomendações prioritárias

1. **P1 · Bloquear merge com falha** (D-02): o GitHub Actions já roda `npm test` em todo PR; falta exigir o resultado na proteção da `main`.
2. **P1 · Testes de tela** (D-01): Playwright cobrindo o convite (com/sem anamnese, com/sem agenda, online), a baixa no painel e a página do aluno.
3. **P1 · Limite de tentativas** (D-10): regra de rate limiting da Cloudflare para `/api/conta/entrar`, `/api/conta/redefinir` e `/api/admin/entrar`.
4. **P2 · Alertas** (D-11): aviso ativo quando a cópia falhar ou atrasar e quando houver erro recorrente no webhook.
5. ~~**P2 · Preview com banco próprio** (D-05)~~: feito em 14/12/2026.
6. **P2 · Auditoria da administração** (D-12).
7. ~~**P2 · Landing page do personal** (D-17)~~: feito em 23/12/2026 (F27).
8. **P3 · Modularizar `api.js` e `painel.js`** (D-03, D-04) aos poucos, a cada funcionalidade tocada.

## 14.5 Riscos de manutenção e escalabilidade

| Risco | Gatilho | Mitigação |
|---|---|---|
| Regressão silenciosa na interface | mudança em `painel.js`/`convite.js` | D-01, D-02 |
| Esquecer dados novos na exclusão/exportação | nova tabela ligada ao aluno | checklist em [07 §7.18](07-documentacao-tecnica.md#718-como-implementar-uma-funcionalidade-nova-com-segurança) |
| Modelo de IA desativado | anúncio da Cloudflare | `MODELOS` com alternativa; `AI_MODEL` |
| Limites do plano gratuito (D1, Workers AI, KV) | crescimento de clientes | acompanhar uso no painel da Cloudflare |
| Mudança na API do Mercado Pago | depreciação de endpoint | testes simulados + conferência manual após mudanças |
