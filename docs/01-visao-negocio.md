# 1. Visão de Negócio

[← Índice](README.md) · Próximo: [Funcionalidades →](02-funcionalidades.md)

> **Legenda de confiabilidade** (usada em toda a documentação)
> - **[C] Comprovado:** está no código-fonte, nos testes ou na configuração, com referência ao arquivo.
> - **[I] Inferido:** dedução a partir do código ou dos textos do app, sem regra explícita.
> - **[V] Validar:** depende de decisão ou informação de negócio que não está no código.

## 1.1 Contextualização

O **Renova.AI** é um aplicativo web (PWA) para **personal trainers** gerenciarem seus alunos e as mensalidades que recebem, sem integração bancária e sem "cara de cobrança". O personal recebe pelos meios habituais (Pix direto, dinheiro etc.) e apenas confirma no app. O aluno não tem login: acessa um link pessoal com a sua "trilha" de meses de treino, selos e uma imagem de conquista para compartilhar nas redes. **[C]** `README.md`, `public/index.html`, `public/js/aluno.js`.

O produto começou como um sistema de **renovação de mensalidade gamificada** (o aluno "desbloqueia" cada mês pagando por Pix) e evoluiu para **gestão de alunos e controle financeiro do personal**, mantendo a jornada do aluno como diferencial. **[I]** pela ordem das conversões de banco em `lib/banco.js` (versões 2 a 15) e pelos textos do `README.md`.

O próprio Renova.AI é um negócio por assinatura: o personal tem 7 dias de teste e depois assina um plano pago pelo Mercado Pago. **[C]** `lib/assinatura.js` (`CONFIG_PADRAO`), `src/api.js` (`rotasAssinatura`).

Responsável legal: empresa individual com CNPJ informado nos Termos de uso, sediada em Goiânia/GO. **[C]** `public/termos.html`, `public/js/planos.js` (`RECEBEDOR`).

## 1.2 Problema de negócio

| Problema | Como aparece no dia a dia do personal | Como o Renova.AI responde |
|---|---|---|
| Controle manual de quem pagou | Agenda de papel ou planilha com valor, vencimento e "pagou?" de cada aluno | Mensalidades geradas sozinhas por aluno e mês, com situação pago / pendente / atrasado / em pausa (F07) |
| Constrangimento ao cobrar | O personal evita cobrar para não estremecer a relação | Lembretes leves por WhatsApp que falam da jornada do aluno, nunca de dívida (F12, RN-30) |
| Pouca visibilidade financeira | Não sabe quanto recebeu, quanto falta e quem está atrasado | Dashboard com recebido, previsto, a vencer, em atraso e comparação entre meses (F10) |
| Conferência de comprovantes | Alunos mandam prints do Pix no WhatsApp; conferir e anotar toma tempo | Leitura do comprovante no próprio celular, identificação do aluno e baixa em um toque (F13) |
| Horários vagos | Responder "quais horários você tem?" exige olhar a agenda inteira | Agenda com mapa da semana, horários vagos e mensagem pronta (F14) |
| Conhecer o aluno | Informações de saúde e objetivos ficam dispersas | Anamnese informal no autocadastro, com alertas de saúde (F15) |
| Formalizar a contratação | Valores e condições combinados por mensagem | Proposta com aceite registrado por nome, CPF, data, hora e IP (F16) |
| Retenção do aluno | Alunos param sem perceber o próprio progresso | Trilha de meses, selos e imagem para compartilhar (F18) |

## 1.3 Objetivos

**Objetivo geral [I]:** permitir que o personal trainer controle alunos e mensalidades com o mínimo de esforço e sem desgastar a relação com o aluno, e que o aluno enxergue sua evolução como uma conquista.

**Objetivos específicos:**

| ID | Objetivo | Evidência |
|---|---|---|
| OB-01 | Controlar mensalidades e pacotes de aulas de cada aluno, com baixa simples | F07, F09, F13 |
| OB-02 | Dar visibilidade financeira ao personal (mês a mês, por modalidade) | F10 |
| OB-03 | Reduzir o atrito de cadastrar alunos (autocadastro por link) | F05, F06 |
| OB-04 | Lembrar o aluno de forma leve, pelo WhatsApp do próprio personal | F12 |
| OB-05 | Organizar a agenda e responder rápido sobre horários vagos | F14 |
| OB-06 | Conhecer melhor cada aluno (anamnese) e formalizar a contratação (proposta) | F15, F16 |
| OB-07 | Engajar o aluno com trilha, selos e conquista compartilhável | F18, F19 |
| OB-08 | Sustentar o produto com assinatura recorrente do personal | F20, F21 |
| OB-09 | Cumprir LGPD e Marco Civil (consentimentos, exportação, exclusão, registros de acesso) | F02, F22, F24 |
| OB-10 | Proteger a operação contra perda de dados | F23 |

## 1.4 Público-alvo

- **Personal trainers autônomos** que atendem presencialmente, online ou dos dois jeitos, cobram por mensalidade ou pacote de aulas e recebem principalmente por Pix. **[C]** modalidades em `src/api.js` (`MODALIDADES_PERSONAL`); pacotes em `lib/pacotes.js`.
- **Alunos** desses personais (sem conta no app). **[C]**
- Uso predominante no **celular**: layout de coluna única, PWA instalável, gestos de arrastar para fechar janelas. **[C]** `public/estilo.css`, `public/manifest.webmanifest`, `janelaDeslizante()` em `public/js/painel.js`.
- Mercado brasileiro: Pix, WhatsApp, LGPD, moeda real, fuso de Brasília. **[C]** `lib/pix.js`, `hojeBR()` em `lib/jornada.js`.

## 1.5 Atores e responsabilidades

| Ator | Como acessa | Responsabilidades | Evidência |
|---|---|---|---|
| **Personal** (usuário pagante) | `/painel` com e-mail e senha | Cadastrar e confirmar alunos, dar baixa nos pagamentos, registrar pausas e aulas, configurar agenda, Pix, proposta e frases, assinar o app | `public/js/painel.js` |
| **Aluno** | Link de convite `/c/<link>` e link pessoal `/a/<código>`; sem senha | Fazer o autocadastro (e a anamnese), ver a trilha, pagar por Pix e avisar "Já paguei", compartilhar a conquista, aceitar propostas em `/p/<código>` | `public/js/convite.js`, `aluno.js`, `proposta.js` |
| **Administração do Renova.AI** | `/admin` com a chave `ADMIN_KEY` | Acompanhar usuários e receita, ajustar acesso (dias, cortesia, suspensão), lançar pagamento recebido por fora, gerar código de recuperação, configurar preços, gerir cópias de segurança | `public/js/admin.js`, `rotasAdmin` em `src/api.js` |
| **Mercado Pago** (sistema externo) | API REST e avisos (webhook) | Processar Pix, cartão e renovação automática da assinatura do personal | `lib/mercadopago.js` |
| **Cloudflare** (plataforma) | Workers, D1, KV, Workers AI, Cron | Hospedar, persistir, gerar texto com IA e executar rotinas agendadas | `wrangler.jsonc` |
| **Serviços de push** (Google, Apple, Mozilla, Microsoft) | Web Push | Entregar a notificação de aniversário ao celular do personal | `lib/webpush.js` |
| **Agendador** (Cron Trigger) | Diário às 8h e domingo às 3h (Brasília) | Avisos de aniversário, limpeza de registros e cópia de segurança | `src/worker.js` (`scheduled`) |

## 1.6 Benefícios esperados

- **Tempo:** baixa em um toque, comprovante lido automaticamente, cadastro feito pelo aluno. **[I]**
- **Previsibilidade financeira:** recebido por data real, previsto do mês e dos meses futuros, em atraso. **[C]** `serieMensal()` e `projecaoDoMes()` em `lib/mensalidades.js`.
- **Relação preservada:** a mensagem ao aluno nunca usa "cobrança", "dívida" ou "atraso". **[C]** prompt em `src/api.js` (rota `ia/lembrete`) e `textoLembrete()` em `painel.js`.
- **Retenção do aluno:** selos (Bronze, Prata, Ouro, Diamante, anos) e sequência de meses. **[C]** `lib/jornada.js`.
- **Segurança jurídica:** aceite da proposta com CPF, IP e cópia imutável do texto. **[C]** tabela `propostas`.
- **Indicadores de sucesso:** não há metas definidas no código. **[V]**

## 1.7 Processos de negócio atendidos

```mermaid
flowchart LR
  A[Captação<br/>proposta e horários vagos] --> B[Cadastro<br/>convite ou personal]
  B --> C[Confirmação<br/>forma de cobrança e horário]
  C --> D[Ciclo mensal<br/>mensalidade gerada]
  D --> E{Pagou?}
  E -- sim --> F[Baixa<br/>toque ou comprovante]
  E -- não --> G[Lembrete leve<br/>WhatsApp]
  G --> E
  F --> H[Trilha do aluno avança<br/>selo e conquista]
  D --> I[Pausa<br/>sem cobrança ou mantida]
  I --> D
  H --> D
  D --> J[Inativação / exclusão]
```

| Processo | Funcionalidades |
|---|---|
| P1. Captação de alunos | F14 (horários vagos), F16 (proposta) |
| P2. Cadastro e confirmação | F04, F05, F06, F15 |
| P3. Ciclo mensal de recebimento | F07, F08, F09, F12, F13 |
| P4. Acompanhamento financeiro | F10, F11, F22 (planilhas) |
| P5. Relacionamento e engajamento | F17, F18, F19 |
| P6. Divulgação e assinatura do Renova.AI | F27, F20, F21 |
| P7. Privacidade e continuidade | F02, F22, F23, F24 |

## 1.8 Escopo e limitações

**Dentro do escopo [C]:** gestão de alunos, mensalidades, pacotes, pausas, agenda semanal fixa, anamnese, propostas, aniversários, lembretes manuais por WhatsApp, leitura de comprovantes no celular, trilha do aluno, assinatura do personal, administração, exportação, exclusão, cópias de segurança e registros de acesso.

**Fora do escopo / limitações conhecidas:**

| Limitação | Situação | Evidência |
|---|---|---|
| Não processa o pagamento do aluno ao personal; o Pix é estático e a confirmação é manual | Decisão de produto [C] | `lib/pix.js`, `README.md` |
| Não envia mensagens automaticamente; o personal envia pelo próprio WhatsApp (link `wa.me`) | Decisão de produto [C] | `folhaFila()` em `painel.js` |
| Não há envio de e-mail (recuperação de senha é por código) | [C] | `README.md` (Recuperação de senha) |
| Agenda só de horários **fixos semanais** (sem aulas avulsas, feriados ou remarcações) | [C] | `lib/agenda.js` |
| Um personal por conta (sem equipes ou estúdios com vários profissionais) | [C] | modelo de dados (`personais` 1–N `alunos`) |
| Limites: 500 alunos por personal, 60 frases, 2.000 propostas, 10 aparelhos com notificação | [C] | `src/api.js` |
| Sem publicação em lojas de apps; instalação pela tela de início | Decisão [C] | `public/js/instalar.js` |
| A página de vendas (`/`) não traz depoimentos: só entram quando forem reais e verificáveis | Decisão de comunicação [C] | `public/index.html` |
| Indicadores de sucesso e metas comerciais | Não definidos [V] | — |

## 1.9 Indicadores de sucesso

O código já calcula alguns indicadores na administração **[C]** (`resumoAdmin()` em `src/api.js`):

| Indicador | Cálculo no código |
|---|---|
| Usuários por situação | teste, ativa, cortesia, teste encerrado, vencida, suspensa |
| Novos em 30 dias | contas com `criado_em` nos últimos 30 dias |
| Conversão do teste | pagantes ÷ (pagantes + testes encerrados) |
| Receita do mês e mês anterior | pagamentos aprovados por mês de aprovação (Brasília) |
| Receita recorrente mensal (MRR) | assinantes ativos × preço do plano ÷ meses do plano |
| Renovação automática ativa | assinantes com recorrência `ativa` |
| Exclusões de conta | total, últimos 30 dias e motivos |
| Estornos em 30 dias | pagamentos `reembolsado` atualizados nos últimos 30 dias |

Metas (ex.: conversão mínima, churn aceitável) **não estão definidas** e precisam ser validadas com o negócio **[V]**.

## 1.10 Glossário de negócio (resumo)

O glossário completo está em [15-glossario.md](15-glossario.md). Termos essenciais:

- **Mensalidade:** cobrança de um aluno em um mês, com valor previsto e vencimento.
- **Baixa:** registrar que uma mensalidade ou pacote foi recebido.
- **Pausa:** período sem treino; por padrão a mensalidade que vence nele não é cobrada.
- **Pacote de aulas:** forma de cobrança por quantidade de aulas, com saldo.
- **Trilha / jornada:** sequência de meses de treino do aluno, com selos.
- **Convite:** link `/c/<link>` em que o aluno faz o autocadastro.
- **Assinatura:** plano que o personal paga para usar o Renova.AI.
