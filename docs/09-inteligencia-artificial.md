# 9. Inteligência Artificial e Processamento de Documentos

[← APIs e integrações](08-apis-integracoes.md) · [Índice](README.md) · Próximo: [Manual do usuário →](10-manual-usuario.md)

O Renova.AI usa IA em dois pontos de naturezas diferentes:

| Uso | Tecnologia | Natureza | Onde roda | Decide algo sozinho? |
|---|---|---|---|---|
| **Texto** (frases da conquista e lembretes) | Modelos de linguagem Llama no Cloudflare Workers AI | **Probabilística** (gera texto livre) | Servidor | Não: o personal aprova antes de usar |
| **Leitura de comprovantes** | OCR Tesseract.js (rede neural LSTM) + pdf.js, seguidos de regras determinísticas | OCR é estatístico; extração, identificação e validações são **determinísticas** | Celular do personal | Não: o personal confirma cada baixa |

## 9.1 Geração de texto (RI-02; RF-23; RN-30)

### Objetivo

Variar o texto das mensagens e das frases sem esforço do personal, mantendo o tom leve do produto.

### Modelos e provedor

- Ordem de tentativa (`MODELOS` e `pedirIA()` em `src/api.js`): `env.AI_MODEL` (opcional) → `@cf/meta/llama-3.3-70b-instruct-fp8-fast` → `@cf/meta/llama-3.1-8b-instruct-fast`. Se um falhar ou responder vazio, tenta o próximo.
- Parâmetros: `max_tokens: 350`, `temperature: 0.9` (alta, para variedade).
- O comentário no código registra que o antigo `@cf/meta/llama-3.1-8b-instruct` foi desativado pela Cloudflare em 30/05/2026.

### Engenharia de prompt

**Frases da conquista** (`POST /api/ia/frases`):
- Sistema: frases curtas em português do Brasil para alunos postarem nos stories; responder só com as frases, uma por linha, sem numeração, aspas ou emojis.
- Usuário: 5 frases em primeira pessoa, até 80 caracteres, no tom escolhido (zoeiro, motivador, carinhoso), podendo brincar com o nome do personal; tema "mais um mês de treino"; **proibido** falar de dinheiro, pagamento, corpo, peso ou dieta; nada ofensivo.

**Lembrete** (`POST /api/ia/lembrete`):
- Sistema: mensagem curta de WhatsApp em nome de um app de personal; só a mensagem, sem aspas, sem link, sem explicações.
- Usuário: até 2 frases no tom do personal, celebrando a jornada e convidando a ver o cartão e desbloquear o próximo mês (ou renovar o pacote); **nunca** usar "cobrança", "dívida", "atraso", "débito" ou "vencido"; no máximo 1 emoji; usar **só os fatos** fornecidos.
- Fatos montados de forma determinística pelo servidor: primeiro nome do aluno, nome do personal, meses de treino, próximo mês (ou saldo do pacote), selo do próximo marco, se está em pausa. Não são enviados WhatsApp, valores, sobrenome nem dados de saúde.

### Pós-processamento e validação (determinístico)

| Etapa | Frases | Lembrete |
|---|---|---|
| Limpeza | tira numeração, marcadores e aspas de cada linha | tira aspas das pontas |
| Filtro | mantém linhas com 8 a 110 caracteres; no máximo 5 | corta em 400 caracteres |
| Falha | nenhuma frase válida → 503 "A IA não trouxe frases boas agora" | — |
| Link | — | o painel acrescenta o link do aluno depois do texto da IA |

Não há validação automática de palavras proibidas na saída: a garantia vem do prompt e da **revisão humana obrigatória** (o texto aparece numa caixa editável; frases só entram na lista ao tocar "Usar").

### Erros e limites

- Sem binding `AI`: 503 "A IA ainda não está ligada neste app".
- Limite diário gratuito (erro 4006 / "daily free allocation"): 503 com a mensagem de que a IA volta amanhã.
- Outras falhas: 503 genérico; o texto padrão continua disponível.

### Riscos e mitigação

| Risco | Mitigação atual | Recomendação |
|---|---|---|
| Alucinação (fatos inventados no lembrete) | Prompt restrito aos fatos; personal revisa | Validar a saída contra uma lista de palavras proibidas antes de mostrar |
| Tom inadequado ou ofensivo | Prompt e revisão humana | Idem |
| Indisponibilidade / cota | Modelo alternativo; texto padrão | Monitorar erros 4006 no log |
| Privacidade | Só primeiro nome e números vão ao modelo; Workers AI roda na Cloudflare | Manter sem dados sensíveis |

### Custos e desempenho

Usa a cota gratuita diária do Workers AI (RNF-01). Uma chamada por toque em "Reescrever com IA" ou "Sugerir frases"; não há chamadas automáticas.

### Rastreabilidade

As respostas da IA não são registradas. A frase aceita fica em `frases` com `origem = 'ia'`; o lembrete enviado não é guardado (só a data em `alunos.lembrado_em`).

## 9.2 Leitura de comprovantes (RF-21; RN-47; RI-04)

### Objetivo

Transformar o comprovante de Pix que o aluno mandou em uma baixa, sem digitação e sem enviar a imagem ao servidor.

### Estratégia de processamento

```mermaid
flowchart TB
  A["Arquivo (≤ 10 MB)<br/>imagem ou PDF"] --> B{"PDF com ≥ 40 caracteres de texto?"}
  B -- sim --> C["pdf.js: texto direto<br/>origem 'pdf-texto'"]
  B -- não --> D["Rasteriza / reduz a ≤ 2000 px"]
  D --> E["Tesseract (por) modo PSM 6"]
  E --> F{"Achou valor e pagador?"}
  F -- não --> G["Segunda leitura PSM 3<br/>junta os textos"]
  F -- sim --> H
  G --> H["Texto bruto"]
  C --> H
  H --> I["extrairDados() — regras"]
  I --> J["encontrarAluno() — semelhança"]
  I --> K["chaveDoComprovante() — SHA-256"]
  J & K --> L["Tela de confirmação"]
```

- **Pré-processamento** (`public/comprovante/leitura.js`): limite de 10 MB; imagens reduzidas a no máximo 2.000 px; PDF com texto é lido sem OCR; PDF digitalizado é rasterizado; um único worker do Tesseract é reaproveitado na fila; bibliotecas carregadas do jsDelivr só na primeira leitura; o arquivo existe só na memória e é descartado (`arquivos[i] = null`).

### Extração e interpretação (determinística, `extracao.js`)

| Dado | Como é obtido |
|---|---|
| Pagador e recebedor | rótulos de origem e destino de vários bancos (Nubank, Inter, Itaú, Mercado Pago, Bradesco, PicPay, Santander, Caixa…), ignorando linhas de instituição e campos técnicos |
| Valor | `R$ 1.250,00`, `R$ 300` (sem centavos) ou número no formato brasileiro, sem confundir com outros números |
| Data | numérica, por extenso ou, na falta, a data embutida no ID da transação |
| ID da transação (E2E) | padrão do identificador Pix |

### Identificação do aluno

`encontrarAluno()`:
1. **Pagador já conhecido** ("Maria paga pelo Lucas"): resolve direto; se a mesma pessoa paga por dois alunos, pergunta.
2. **Semelhança de nomes** (`semelhancaNomes()`, 0 a 1): normaliza acentos, caixa e partículas; tolera abreviações e erro de uma letra do OCR; **o primeiro nome precisa bater** (a mãe com o mesmo sobrenome não é confundida com o filho); candidatos a partir de 0,6.
3. **Decisão:** um candidato → único; o melhor com ≥ 0,95 e o segundo < 0,75 → único; senão → ambíguo, sugerindo quem tem o valor igual à mensalidade.
4. **Recebedor:** confere se o Pix foi para o personal (nome do cadastro ou da chave Pix); se não, alerta.

### Critérios de aprovação, bloqueio e revisão humana

| Situação | Comportamento |
|---|---|
| Arquivo sem valor, pagador nem ID | "Não encontramos dados de pagamento" → lançar manualmente |
| Aluno único, valor lido, recebedor ok | "pronto para confirmar" (mesmo assim exige toque) |
| Ambíguo ou desconhecido | "precisa da sua ajuda": escolher ou buscar o aluno |
| Mesmo ID Pix já usado | **bloqueado** (servidor também barra com índice único) |
| Sem ID, mesmo pagador+valor+data | alerta "parece que já foi lançado" |
| Valor diferente da mensalidade/pacote | alerta |
| Mês já pago | servidor recusa (409) |

**Toda baixa é confirmada pelo personal**: a leitura só pré-preenche. Valor e data podem ser corrigidos na tela.

### Qualidade e avaliação

- Testes determinísticos em `testes/comprovante-leitura.test.js` (layouts de bancos, OCR com ruído, homônimos, mãe e filho, pagador salvo, valor sem centavos, data pelo ID).
- Avaliação registrada no projeto (24/11/2026): OCR real em prints simulados de 8 bancos, originais e comprimidos como no WhatsApp: 80/80 campos; 8/8 baixas corretas na tela. **[C]** documento do projeto "Leitura de comprovantes".
- Pendências de validação em produção: compartilhamento do WhatsApp num Android real; prints reais de clientes **[V]**.

### Segurança e privacidade

- A imagem e o PDF nunca saem do celular; o servidor recebe aluno, mês, valor, data e o **hash** da chave (SHA-256 com prefixo); o ID Pix em si não é guardado.
- O hash não permite recuperar o comprovante.
- Nomes de pagadores lembrados ficam em `pagadores` (apagados com o aluno ou a conta).

### Custos e desempenho

Sem custo de servidor (processamento no aparelho). A primeira leitura baixa as bibliotecas (alguns MB) e é mais lenta; as seguintes reaproveitam o worker.

## 9.3 Probabilístico × determinístico

| Decisão | Tipo | Onde |
|---|---|---|
| Texto das frases e do lembrete | Probabilística (LLM) | Workers AI |
| Reconhecimento de caracteres na imagem | Estatística (OCR) | Tesseract no celular |
| Quais campos são pagador, valor, data, ID | Determinística (regras e expressões regulares) | `extracao.js` |
| Qual aluno pagou | Determinística (pontuação de semelhança com limiares fixos) | `extracao.js` |
| Comprovante repetido | Determinística (hash + índice único) | `extracao.js`, banco |
| Baixa da mensalidade | Humana (confirmação) + determinística (validações do servidor) | `src/api.js` |
| Situação financeira, trilha, selos | Determinística | `lib/` |

## 9.4 Governança de IA

- **Revisão humana obrigatória** em todos os usos (RN-30, RN-47).
- **Sem dados sensíveis** enviados ao modelo de linguagem.
- **Sem decisões automáticas** com efeito financeiro ou legal tomadas por IA.
- **Recomendações:** filtro automático de palavras proibidas na saída da IA; registro (sem dados pessoais) de falhas e de taxa de aceitação das sugestões; revisão periódica dos modelos disponíveis no Workers AI.
