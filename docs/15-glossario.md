# 15. Glossário

[← Diagnóstico e recomendações](14-diagnostico-recomendacoes.md) · [Índice](README.md)

## 15.1 Termos de negócio

| Termo | Significado | Onde aparece |
|---|---|---|
| **Personal** | Personal trainer que usa e paga o Renova.AI | todo o app |
| **Aluno** | Cliente do personal; não tem conta | `alunos` |
| **Convite / link de cadastro** | Endereço `/c/<link>` em que o aluno se cadastra | F05 |
| **Link do aluno / cartão** | Endereço `/a/<código>` com a trilha do aluno | F18 |
| **Cadastro novo** | Aluno que se cadastrou pelo convite e aguarda confirmação (`status = 'novo'`) | F06 |
| **Ativo / inativo** | Aluno que treina / que parou (não gera cobranças) | RN-14 |
| **Mensalidade** | Valor devido por um aluno em um mês, com vencimento | F07 |
| **Mês de controle** | Primeiro mês com mensalidade controlada pelo app | `mes_controle` |
| **Mês anterior** | Mês de treino de antes do controle; aparece no histórico sem ser dívida | RN-06 |
| **Baixa** | Registro de que o pagamento foi recebido | F07, F13 |
| **Pendente** | Mensalidade em aberto que ainda não venceu | RN-03 |
| **Atrasado / em atraso / inadimplente** | Mensalidade em aberto com vencimento passado / aluno com pelo menos uma | RN-03 |
| **Dispensada** | Mensalidade que não será cobrada | RN-03 |
| **Pagamento adiantado** | Mês futuro já pago | RN-09 |
| **"Já paguei" / informado** | Aviso do aluno de que pagou; o personal ainda confirma | RN-24 |
| **Pausa** | Período sem treino; por padrão sem cobrança | F08 |
| **Pacote de aulas** | Cobrança por quantidade de aulas; **saldo** = aulas restantes | F09 |
| **Recebido** | Soma do que entrou no mês, pela data real | RN-07 |
| **Previsto** | Soma das mensalidades do mês (ou estimativa, em meses futuros) | F10 |
| **Trilha / jornada** | Sequência de meses de treino do aluno | F18 |
| **Selo / marco** | Bronze (1), Prata (3), Ouro (6), Diamante (12), "N anos" | RN-21 |
| **Sequência** | Meses pagos seguidos | RN-20 |
| **Conquista / arte** | Imagem para o aluno compartilhar | F18, F19 |
| **Lembrete** | Mensagem leve enviada pelo WhatsApp do personal | F12 |
| **Agenda / grade de atendimento** | Dias e períodos em que o personal atende, divididos pela duração da aula, mais os horários avulsos | F14 |
| **Horário avulso** | Aula com início livre num dia (ex.: 7h30 num dia de hora em hora), para horários quebrados ou outro local | F14, RN-31 |
| **Compromisso** | Horário da grade reservado pelo personal (treino, outro local, indisponível); não tem vaga | F14, RN-51 |
| **Ocupação / período do dia** | Vagas ocupadas ÷ vagas da semana, no total, por dia e por período (manhã, almoço… definidos pelo personal) | F14, RN-52 |
| **Janela livre** | Dois ou mais horários vazios seguidos num dia | F14, RN-52 |
| **Horário vago / livre** | Horário da grade com vaga | F14 |
| **Conflito** | Horário com mais alunos que vagas | RN-29 |
| **Modalidade** | Presencial ou online | RN-33 |
| **Anamnese** | Ficha sobre objetivos, rotina, saúde e jeito do aluno | F15 |
| **Proposta** | Documento com valores e condições que o aluno aceita pelo link | F16 |
| **Plano em destaque** | Valor sugerido ao aluno numa proposta | F16 |
| **Assinatura / plano** | O que o personal paga para usar o app (mensal, trimestral, semestral, anual) | F20 |
| **Teste grátis** | 7 dias iniciais sem pagar | RN-37 |
| **Renovação automática** | Cobrança recorrente no cartão do personal | RN-39 |
| **Cortesia** | Acesso liberado pela administração, sem prazo | F21 |
| **Momento do contato** | Situação do personal que define a mensagem sugerida à administração | F28 |
| **Painel travado** | Teste ou plano vencido: o painel mostra os planos | RN-38 |
| **Estorno / contestação** | Devolução total ou chargeback de um pagamento da assinatura | RN-40 |
| **Pagador lembrado** | "Maria paga pelo Lucas" | RN-47 |

## 15.2 Termos técnicos

| Termo | Significado |
|---|---|
| **Worker** | Programa que roda na rede da Cloudflare e atende as requisições |
| **D1** | Banco SQLite gerenciado da Cloudflare |
| **KV** | Armazenamento chave-valor da Cloudflare (cópias de segurança) |
| **Workers AI** | Modelos de IA executados pela Cloudflare |
| **Cron Trigger** | Agendamento de execução periódica do Worker |
| **Binding** | Ligação do Worker a um recurso (`DB`, `BACKUPS`, `AI`, `ASSETS`) |
| **PWA** | Site que pode ser instalado como app (manifest + service worker) |
| **Service worker** | Script do navegador que recebe notificações e compartilhamentos |
| **Web Push / VAPID** | Padrão de notificação do navegador / identificação do servidor que envia |
| **BR Code / Pix copia e cola** | Texto padronizado pelo Banco Central que representa uma cobrança Pix |
| **E2E (ID da transação Pix)** | Identificador único de uma transferência Pix |
| **Hash (SHA-256)** | Resumo irreversível de um texto, usado para detectar repetição |
| **OCR** | Reconhecimento de texto em imagem (Tesseract.js) |
| **Webhook** | Aviso que o Mercado Pago envia ao app |
| **Preapproval** | Assinatura recorrente do Mercado Pago |
| **Checkout Pro** | Página de pagamento hospedada pelo Mercado Pago |
| **Idempotência** | Repetir a mesma operação não muda o resultado |
| **Slug** | Parte do endereço escolhida pelo personal (`/c/rafa`) |
| **Token** | Código aleatório que identifica o link do aluno ou da proposta |
| **Lote atômico (batch)** | Conjunto de gravações que entra inteiro ou não entra |
| **Migração / conversão** | Mudança versionada da estrutura ou dos dados do banco |

## 15.3 Siglas

| Sigla | Significado |
|---|---|
| F | Funcionalidade ([02](02-funcionalidades.md)) |
| RF / RNF / RI | Requisito funcional / não funcional / de integração ([03](03-requisitos.md)) |
| RN | Regra de negócio ([04](04-regras-negocio.md)) |
| OB | Objetivo de negócio ([01](01-visao-negocio.md)) |
| DA | Decisão arquitetural ([06](06-arquitetura-software.md)) |
| S | Risco de segurança ([13](13-seguranca-governanca.md)) |
| D | Ponto do diagnóstico ([14](14-diagnostico-recomendacoes.md)) |
| LGPD | Lei Geral de Proteção de Dados (Lei 13.709/2018) |
| CDC | Código de Defesa do Consumidor |
| CREF | Registro no Conselho Regional de Educação Física |
| MRR | Receita recorrente mensal |
| [C] / [I] / [V] | Comprovado / Inferido / Validar com o negócio |
