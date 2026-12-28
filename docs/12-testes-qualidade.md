# 12. Estratégia de Testes e Qualidade

[← Instalação e operação](11-instalacao-operacao.md) · [Índice](README.md) · Próximo: [Segurança e governança →](13-seguranca-governanca.md)

## 12.1 Como rodar

```bash
npm test                                     # node --test testes/*.test.js
node --test testes/revisao.test.js           # um arquivo
node testes/servidor-local.js                # conferência manual das telas
MP_SIMULADO=1 node testes/servidor-local.js  # com Mercado Pago simulado
```

Ferramentas: `node:test` e `node:assert` (nativos do Node 22+), banco `node:sqlite` em memória com a interface do D1 (`testes/banco-falso.js`), Mercado Pago e IA simulados por funções injetadas no `env` (`MP_FETCH`, `AI`, `PUSH_FETCH`). Não há dependências externas.

**Situação atual:** 22 arquivos, **130 testes, todos passando** (dezembro de 2026).

## 12.2 Tipos de teste existentes

| Tipo | Como é feito | Exemplos |
|---|---|---|
| **Unitário** (regras puras) | chama as funções de `lib/` e de `public/js/` compartilhados | `logica.test.js`, `comprovante-leitura.test.js`, partes de `agenda`, `anamnese`, `proposta`, `assinatura`, `aniversario` |
| **Integração** (API + banco) | chama `atenderApi()` com `Request` real e banco SQLite em memória | `api.test.js`, `comprovantes.test.js`, `pacotes.test.js`, `revisao.test.js` |
| **Integração com serviço simulado** | Mercado Pago, IA e Web Push falsos | `assinatura.test.js`, `renovacao.test.js`, `estorno.test.js`, `aniversario.test.js` |
| **Migração** | cria o banco no formato antigo e roda `prepararBanco()` | `migracao.test.js`, `revisao.test.js` (versão 17) |
| **Funcional de ponta a ponta** | fluxos completos pela API (personal → aluno → pagamento) | `api.test.js` ("fluxo completo"), `proposta.test.js`, `agenda.test.js` ("fluxo") |
| **Interface (front-end)** | **não automatizado**; conferência manual no servidor local | — |
| **Desempenho** | **não existe** | — |
| **Segurança** | parcial: isolamento entre personais, assinatura do webhook, criptografia do Web Push, exportação sem segredos | `comprovantes.test.js`, `assinatura.test.js`, `aniversario.test.js`, `dados-e-termos.test.js` |

## 12.3 Arquivos de teste e o que cobrem

| Arquivo | Testes | Cobre | Requisitos / regras |
|---|---|---|---|
| `logica.test.js` | 18 | Pix (CRC16, estrutura, chaves), meses, trilha, selos, sequência, fila, pausa, meses anteriores, dashboard, adiantado, vencimento 29–31 | RF-13, RF-19, RF-28, RF-29 · RN-01–RN-09, RN-19–RN-22, RN-25 |
| `api.test.js` | 3 | fluxo completo (conta, recuperação, aluno, convite, renovação, frases, foto, IA), entrada do Worker (API, endereços bonitos, arquivos), vencimento 31/32 | RF-01–RF-04, RF-08, RF-10, RF-23, RF-29, RF-31 · RN-02, RN-24, RN-26, RN-46, RN-49, RN-50 |
| `agenda.test.js` | 6 | grade, erros, mapa da semana, vagas, fluxo personal↔convite, quem já treina | RF-32–RF-34, RF-10 · RN-29, RN-31, RN-32 |
| `agenda-ocupacao.test.js` | 8 | horários avulsos (grade e erros), problemas por dia e troca de modo, compromissos, períodos do dia, nomes na célula, ocupação, fluxo pela API (convite, conflito, grade que muda) | RF-44–RF-47 · RN-29, RN-31, RN-51–RN-53 |
| `anamnese.test.js` | 5 | roteiro, validação, alertas, autocadastro com anamnese, liga/desliga | RF-24, RF-25 · RN-34 |
| `aniversario.test.js` | 4 | datas, Web Push (RFC 8291, VAPID), aviso diário | RF-27 · RN-36 · RI-03 |
| `assinatura.test.js` | 6 | preços, acesso, checkout, webhook assinado, teste→trava→Pix/cartão→admin, sem token | RF-06, RF-35, RF-38 · RN-37, RN-38 · RI-01 |
| `renovacao.test.js` | 2 | renovação automática (ativa, cobra, pausa, cancela), sem chave pública | RF-35, RF-36 · RN-39 |
| `estorno.test.js` | 2 | estorno Pix, contestação, aviso repetido, aviso atrasado, recorrência, parcial, resumo | RF-37 · RN-40 |
| `comprovante-leitura.test.js` | 22 | extração por banco, OCR com ruído, identificação, homônimos, pagador salvo, recebedor, hash | RF-21 · RN-47 |
| `comprovantes.test.js` | 5 | baixa, repetido, desfazer, adiantado, pacote, validações, isolamento, exclusão | RF-21, RF-14 · RN-11, RN-12, RN-47 |
| `pacotes.test.js` | 3 | regras do pacote, fluxo pela API, dia escolhido no autocadastro | RF-18, RF-10 · RN-15–RN-17, RN-27 |
| `modalidade.test.js` | 2 | personal dos dois jeitos, só online | RF-07, RF-19 · RN-28, RN-33 |
| `proposta.test.js` | 5 | CPF, condições, modelo, envio→aceite→cadastro, texto próprio | RF-26 · RN-35 |
| `dados-e-termos.test.js` | 4 | termos, autorizações (saúde, imagem), exportação, CSV | RF-05, RF-25, RF-39 · RN-34, RN-41, RN-43 |
| `vendas.test.js` | 5 | preços públicos, preços e links da página de vendas, medição coerente com a política, entrega dos vídeos por trecho | RF-48, RF-49 · RN-54, RN-55 |
| `visitas.test.js` | 4 | aba Visitas sem credencial, leitura do Google simulado (JWT, funil, cache), mensagens de erro, contador sem identificação | RF-50 · RN-57 |
| `contato.test.js` | 6 | celular opcional, autorização e retirada de novidades, momento do contato, anotação da mensagem, primeiros passos e textos | RF-52 a RF-54 · RN-59 a RN-61 |
| `exclusao-e-backup.test.js` | 5 | exclusão de conta, cópias (8, sem sessões, SQL, lista, falha) | RF-40, RF-41 · RN-42, RN-45 |
| `migracao.test.js` | 2 | conversão da primeira versão; versão 2 | RNF-09 |
| `documentacao.test.js` | 5 | a própria documentação: contagem de testes, arquivos e funções citados, rotas e versão do banco, requisitos na matriz, links | — |
| `revisao.test.js` | 8 | pausa "voltar a cobrar", vários meses, vencimento 31, conversão 15, planilha, convite (WhatsApp), registros de acesso, cópia sem fotos | RF-11, RF-15, RF-16, RF-39, RF-41, RF-42 · RN-02, RN-05, RN-10, RN-13, RN-26, RN-44, RN-45 |

## 12.4 Cenários positivos e negativos (amostra)

| Cenário | Tipo | Requisito / regra | Teste |
|---|---|---|---|
| Mensalidade do dia 31 vence em 28/02 | positivo | RN-02 | `logica.test.js`, `revisao.test.js` |
| Vencimento dia 32 é recusado | negativo | RN-02 | `api.test.js` |
| Mês em pausa não conta na trilha | positivo | RN-19 | `logica.test.js` |
| Pagamento de mês antigo não conta em dobro | negativo | RN-19 | `logica.test.js` |
| Mesmo comprovante não dá baixa duas vezes | negativo | RN-47 | `comprovantes.test.js` |
| Personal A não vê nem altera aluno do personal B | negativo (segurança) | isolamento | `comprovantes.test.js` |
| Horário cheio é recusado para aluno novo | negativo | RN-29 | `agenda.test.js` |
| Quem já treina pode marcar horário ocupado | positivo | RN-29 | `agenda.test.js` |
| Aviso do Mercado Pago com assinatura errada é recusado | negativo (segurança) | RI-01 | `assinatura.test.js` |
| Valor pago menor que o plano não libera | negativo | RN-37 | `assinatura.test.js` |
| Estorno repetido não tira duas vezes | negativo | RN-40 | `estorno.test.js` |
| Exportação não traz senha, sessão nem token | negativo (privacidade) | RN-43 | `dados-e-termos.test.js` |
| Banco da primeira versão é convertido sem perda | positivo | RNF-09 | `migracao.test.js` |
| Convite sem anamnese e sem agenda cadastra o aluno (API) | positivo | RF-10 | `revisao.test.js` |

## 12.5 Requisitos sem cobertura automatizada

| Requisito | Risco | Sugestão |
|---|---|---|
| RF-20 filtros e números do Início | número divergente da lista | extrair `noFiltro()` para módulo testável |
| RF-22 fila de lembretes (montagem da mensagem) | texto inadequado | testar `textoLembrete()` separado |
| RF-30 imagem da conquista | quebra de layout | teste visual com navegador sem tela |
| RF-43 PWA e compartilhamento | não instalar / não receber arquivo | roteiro manual em Android e iPhone |
| Fluxos de tela do convite (etapas) | erro de JavaScript que trava o cadastro (ocorreu em dez/2026) | **teste de ponta a ponta com navegador** (Playwright) para convite com e sem anamnese/agenda |
| Desempenho com 500 alunos | painel lento | teste de carga do `GET /api/painel` |

## 12.6 Critérios de aceitação para mudanças

1. `npm test` sem falhas.
2. Teste novo (ou ajustado) para cada regra nova ou alterada, citando o `RN-xx`.
3. Mudança de banco: teste de migração a partir da versão anterior.
4. Conferência manual das telas afetadas no servidor local (celular simulado: 390×844).
5. Documentação atualizada no mesmo pull request; o `documentacao.test.js` acusa contagem, função, rota, versão do banco, requisito ou link desatualizado.
6. Os testes rodam sozinhos em todo pull request (`.github/workflows/testes.yml`).

## 12.7 Estratégia de homologação

Desde 14/12/2026, cada pull request ganha uma **prévia** com endereço próprio e banco D1 só de testes (`renova-ai-previa`), usada para conferir as telas antes do merge [C]. Assinatura, `/admin` e agendador ficam desligados nela: esses fluxos são conferidos no servidor local, com o Mercado Pago simulado. Depois do merge, conferência no endereço de produção. Detalhes em [11 Instalação e operação](11-instalacao-operacao.md).
