# 6. Arquitetura de Software

[← Matriz de rastreabilidade](05-matriz-rastreabilidade.md) · [Índice](README.md) · Próximo: [Documentação técnica →](07-documentacao-tecnica.md)

Este documento descreve a arquitetura **atual (AS-IS)**. A arquitetura recomendada (**TO-BE**) está em [14-diagnostico-recomendacoes.md](14-diagnostico-recomendacoes.md#143-arquitetura-recomendada-to-be).

## 6.1 Visão geral (AS-IS)

O Renova.AI é um **monólito serverless** em um único **Cloudflare Worker**:

- **Back-end:** um Worker (`src/worker.js`) que encaminha `/api/*` para um roteador manual (`src/api.js`) e entrega as páginas estáticas de `public/`.
- **Front-end:** páginas HTML mínimas que carregam módulos JavaScript puros (sem framework e sem build). Cada tela redesenha a interface inteira a partir de um estado em memória (`desenhar()`), criando elementos com a função `el()` (nunca `innerHTML` com texto do usuário).
- **Regras de negócio:** funções puras em `lib/` (e alguns módulos de `public/js/` compartilhados com o servidor), testáveis no Node sem banco.
- **Persistência:** Cloudflare **D1** (SQLite gerenciado); cópias semanais no **KV**.
- **Serviços externos:** Mercado Pago (assinatura), Workers AI (texto), serviços de Web Push (notificação), jsDelivr (bibliotecas de OCR/PDF no celular).

**Estilo e padrões identificados [C]:**

| Padrão | Onde |
|---|---|
| Monólito modular serverless | um Worker, módulos por domínio em `lib/` |
| Núcleo funcional + casca imperativa | `lib/*.js` (cálculo puro) × `src/api.js` (I/O, banco, HTTP) |
| Roteamento por segmentos de URL com `if` encadeados | `rotear()`, `rotasAssinatura()`, `rotasAdmin()` em `src/api.js` |
| Código compartilhado navegador/servidor | `public/js/agenda.js`, `aniversario.js`, `proposta-modelo.js`, `public/comprovante/extracao.js` importados por `src/api.js` e `lib/` |
| Sincronização sob demanda (lazy) | mensalidades criadas quando os dados são lidos (`sincronizar()`), não por agendador |
| Migração versionada e aditiva | `CONVERSOES` em `lib/banco.js` |
| Erro de domínio tipado | classe `Falha` (mensagem + status + dados) → resposta JSON `{ erro }` |
| Idempotência | `aplicado` em `assinatura_pagamentos`; `x-idempotency-key` no Mercado Pago; `ON CONFLICT` em várias gravações |
| PWA | `manifest.webmanifest`, `sw.js` sem cache |

## 6.2 Tecnologias

| Camada | Tecnologia | Versão / observação |
|---|---|---|
| Execução | Cloudflare Workers | `compatibility_date` 2026-11-01 (`wrangler.jsonc`) |
| Banco | Cloudflare D1 (SQLite) | binding `DB` |
| Armazenamento de cópias | Cloudflare KV | binding `BACKUPS` |
| IA | Cloudflare Workers AI | binding `AI`; Llama 3.3 70B fp8 fast, alternativa Llama 3.1 8B fast |
| Agendador | Cron Triggers | `0 11 * * *` e `0 6 * * SUN` (UTC) |
| Arquivos estáticos | Workers Assets | binding `ASSETS`, pasta `public/` |
| Linguagem | JavaScript (ES modules) | sem TypeScript, sem bundler |
| Front-end | HTML + CSS + JS puro | fontes Inter e Space Grotesk (Google Fonts) |
| OCR / PDF (no celular) | Tesseract.js 5.1.1, pdf.js 6.2.108 | via jsDelivr, sob demanda |
| Testes | `node:test`, `node:sqlite` | Node.js 22+; sem dependências |
| Pagamentos | API REST do Mercado Pago | Checkout Pro, Payments, Preapproval, SDK JS v2 (Bricks) no navegador |

## 6.3 Organização dos diretórios

```
/
├── src/
│   ├── worker.js          entrada do Worker: API, endereços bonitos, agendador
│   └── api.js             roteador e regras de orquestração de toda a API
├── lib/                   regras de negócio (servidor) e infraestrutura
│   ├── banco.js           estrutura do D1, migrações versionadas, frases padrão
│   ├── jornada.js         meses, trilha, selos, sequência, vencimento
│   ├── mensalidades.js    geração, situação, dashboard
│   ├── pacotes.js         pacote de aulas
│   ├── agenda.js          grade, vagas, mapa da semana
│   ├── anamnese.js        roteiro, validação, alertas
│   ├── assinatura.js      planos, preços, acesso
│   ├── mercadopago.js     cliente do Mercado Pago
│   ├── pix.js             BR Code (Pix copia e cola)
│   ├── webpush.js         VAPID e criptografia do Web Push
│   ├── avisos.js          rotina diária (aniversários, limpezas)
│   ├── contato.js         momento do personal e autorização para novidades
│   ├── backup.js          cópia semanal e restauração
│   ├── exportar.js        CSV e JSON do personal
│   ├── analytics.js       leitura do Google Analytics (aba Visitas)
│   ├── uso.js             contador de uso das telas
│   └── pagina.js          entrega de página para endereço bonito
├── public/                tudo que o navegador baixa
│   ├── *.html             painel, convite, aluno, proposta, admin, termos, privacidade, página de vendas (index), medicao
│   ├── estilo.css         identidade visual do app
│   ├── vendas.css, vendas/, fontes/   estilo, telas e fontes da página de vendas
│   ├── robots.txt, sitemap.xml, _headers   buscadores e cache
│   ├── manifest.webmanifest, sw.js, icones/
│   ├── js/                telas e regras compartilhadas
│   └── comprovante/       leitura de comprovantes (extração, OCR/PDF, tela, compartilhamento)
├── scripts/restaurar-backup.mjs   cópia (JSON) → SQL
├── testes/                testes automáticos e servidor local
├── docs/                  esta documentação
├── wrangler.jsonc         configuração da Cloudflare
└── package.json           só o script de testes
```

## 6.4 Diagramas

### 6.4.1 Contexto (C4 nível 1)

```mermaid
flowchart TB
  personal(["Personal trainer<br/>(celular)"])
  aluno(["Aluno<br/>(sem conta)"])
  admin(["Administração<br/>Renova.AI"])
  sistema["Renova.AI<br/>controle de alunos e mensalidades"]
  mp[("Mercado Pago")]
  ai[("Workers AI")]
  push[("Serviços de Web Push")]
  cdn[("jsDelivr / Google Fonts")]
  wa[("WhatsApp<br/>(links wa.me)")]
  banco[("Banco do aluno<br/>Pix")]

  personal -- painel, baixas, agenda --> sistema
  aluno -- convite, trilha, proposta --> sistema
  admin -- /admin --> sistema
  sistema -- assinatura do personal --> mp
  mp -- avisos (webhook) --> sistema
  sistema -- frases e lembretes --> ai
  sistema -- notificação de aniversário --> push
  personal -. bibliotecas de OCR/PDF .-> cdn
  personal -. envia mensagens .-> wa
  aluno -. paga Pix copia e cola .-> banco
```

### 6.4.2 Contêineres (C4 nível 2)

```mermaid
flowchart LR
  subgraph Navegador["Navegador / PWA"]
    painel["Painel do personal<br/>public/js/painel.js"]
    convite["Convite<br/>convite.js"]
    alunoP["Página do aluno<br/>aluno.js"]
    proposta["Proposta<br/>proposta.js"]
    adminUI["Administração<br/>admin.js"]
    leitor["Leitor de comprovantes<br/>comprovante/*"]
    sw["Service worker<br/>sw.js"]
  end
  subgraph Cloudflare
    worker["Worker<br/>src/worker.js + src/api.js"]
    assets[("Assets<br/>public/")]
    d1[("D1<br/>SQLite")]
    kv[("KV<br/>BACKUPS")]
    ai[("Workers AI")]
    cron(["Cron Triggers"])
  end
  mp[("Mercado Pago")]
  pushS[("Web Push")]

  painel & convite & alunoP & proposta & adminUI & leitor -- "fetch /api/* (JSON)" --> worker
  worker --> assets
  worker --> d1
  worker --> kv
  worker --> ai
  cron --> worker
  worker <--> mp
  worker --> pushS --> sw
```

### 6.4.3 Componentes do Worker (C4 nível 3)

```mermaid
flowchart TB
  entrada["worker.js<br/>fetch / scheduled"] --> roteador["api.js · rotear()"]
  entrada --> pagina["lib/pagina.js"]
  entrada --> avisos["lib/avisos.js"]
  entrada --> backup["lib/backup.js"]
  roteador --> conta["Conta e termos"]
  roteador --> alunos["Alunos, mensalidades,<br/>pausas, pacotes, aulas"]
  roteador --> conviteR["Convite e página do aluno"]
  roteador --> comp["Comprovantes"]
  roteador --> prop["Propostas"]
  roteador --> ia["IA (pedirIA)"]
  roteador --> assin["rotasAssinatura()"]
  roteador --> adm["rotasAdmin()"]
  alunos --> jornada["lib/jornada.js"] & mens["lib/mensalidades.js"] & pac["lib/pacotes.js"] & agenda["lib/agenda.js"]
  conviteR --> anam["lib/anamnese.js"] & pix["lib/pix.js"] & agenda
  prop --> pm["public/js/proposta-modelo.js"]
  comp --> extr["public/comprovante/extracao.js"]
  assin --> assinLib["lib/assinatura.js"] & mpLib["lib/mercadopago.js"]
  adm --> backup & assinLib
  conta --> exportar["lib/exportar.js"]
  avisos --> webpush["lib/webpush.js"]
  roteador --> banco["lib/banco.js<br/>prepararBanco()"]
```

### 6.4.4 Sequência: autocadastro pelo convite

```mermaid
sequenceDiagram
  actor A as Aluno
  participant C as convite.js
  participant API as api.js
  participant DB as D1
  A->>C: abre /c/rafa
  C->>API: GET /api/convite/rafa
  API->>DB: personal, agenda, ocupantes
  API-->>C: personal, anamnese, modalidades, horários livres
  A->>C: preenche nome, WhatsApp, tipo
  C->>API: POST /api/convite/rafa/verificar
  API-->>C: ok (ou 400/409 com a mensagem)
  A->>C: escolhe horários e responde a anamnese
  C->>API: POST /api/convite/rafa
  API->>API: valida, confere vagas (conferirVagas)
  API->>DB: batch: INSERT aluno 'novo' + horários + vínculo da proposta
  API-->>C: { token }
  C->>A: redireciona para /a/<token>?novo=1
```

### 6.4.5 Sequência: baixa por comprovante

```mermaid
sequenceDiagram
  actor P as Personal
  participant L as leitor-ui.js
  participant R as leitura.js (celular)
  participant E as extracao.js
  participant API as api.js
  participant DB as D1
  P->>L: escolhe print ou PDF
  L->>R: lerComprovante(arquivo)
  R-->>L: texto (pdf.js ou Tesseract)
  L->>E: extrairDados, encontrarAluno, chaveDoComprovante
  L->>API: POST /api/comprovantes/verificar { hash }
  API-->>L: duplicado?
  P->>L: confirma aluno, valor, data e mês
  L->>API: POST /api/comprovantes
  API->>DB: batch: pagar mês ou pacote + comprovante (+ pagador)
  alt mesmo ID Pix já usado
    DB-->>API: UNIQUE
    API-->>L: 409 "já foi lançado"
  else
    API-->>L: ok
  end
```

### 6.4.6 Sequência: assinatura por Pix

```mermaid
sequenceDiagram
  actor P as Personal
  participant UI as planos.js
  participant API as api.js
  participant MP as Mercado Pago
  participant DB as D1
  P->>UI: escolhe plano e Pix
  UI->>API: POST /api/assinatura/checkout
  API->>DB: INSERT pagamento 'aguardando'
  API->>MP: POST /v1/payments (idempotência)
  MP-->>API: QR Code e copia e cola
  API-->>UI: pix
  loop a cada 5 s (até 30 min)
    UI->>API: POST /api/assinatura/verificar
    API->>MP: GET /v1/payments/search
    API->>DB: atualiza status e, se aprovado, liberarPagamento()
  end
  MP-->>API: aviso payment (webhook)
  API->>MP: GET /v1/payments/:id
  API->>DB: registrarPagamentoMP() (estorno → retirarPagamento())
```

### 6.4.7 Fluxo de negócio: ciclo da mensalidade

```mermaid
stateDiagram-v2
  [*] --> aberto: gerada no mês (RN-01)
  [*] --> pausa: vence em pausa sem cobrança (RN-04)
  [*] --> anterior: antes do controle (RN-06)
  aberto --> informado: aluno toca "Já paguei"
  aberto --> confirmado: personal dá baixa
  informado --> confirmado: personal confere e dá baixa
  aberto --> dispensado: personal dispensa
  aberto --> pausa: pausa registrada depois
  pausa --> aberto: pausa removida ou "voltar a cobrar" (RN-05)
  anterior --> confirmado: "foi pago"
  anterior --> aberto: "não foi pago"
  confirmado --> aberto: desfazer
  dispensado --> aberto: voltar a cobrar
```

### 6.4.8 Fluxo de dados: leitura de comprovante

```mermaid
flowchart LR
  arq["Print / foto / PDF<br/>(só na memória do celular)"] --> tipo{PDF com texto?}
  tipo -- sim --> pdf["pdf.js<br/>texto direto"]
  tipo -- não --> ocr["Tesseract.js<br/>PSM 6, depois PSM 3 se faltar dado"]
  pdf & ocr --> txt["Texto bruto"]
  txt --> ex["extrairDados()<br/>pagador, recebedor, valor, data, ID Pix"]
  ex --> id["encontrarAluno()<br/>semelhança de nomes + pagadores salvos + valor"]
  ex --> hash["chaveDoComprovante()<br/>SHA-256"]
  id & hash --> tela["Confirmação pelo personal"]
  tela --> api["POST /api/comprovantes<br/>só dados + hash"]
```

### 6.4.9 Implantação

```mermaid
flowchart LR
  dev["Desenvolvedor"] -- git push --> gh["GitHub<br/>camillaizeki/Camilla-Izeki"]
  gh -- PR merge na main --> build["Cloudflare Workers Builds"]
  build -- deploy --> edge["Worker renova-ai<br/>rede da Cloudflare"]
  gh -- push em outra branch --> previa["Prévia da branch<br/>wrangler preview"]
  previa --- d1p[("D1 renova-ai-previa<br/>dados de teste")]
  edge --- d1[("D1")]
  edge --- kv[("KV BACKUPS")]
  edge --- ai[("Workers AI")]
  segredos["Variáveis e segredos<br/>ADMIN_KEY, MP_*, VAPID_* (opcional)"] -.-> edge
  usuarios["Celulares e navegadores"] -- HTTPS --> edge
```

### 6.4.10 Modelo de dados

```mermaid
erDiagram
  personais ||--o{ alunos : tem
  personais ||--o{ sessoes : abre
  personais ||--o{ frases : escreve
  personais ||--o{ propostas : envia
  personais ||--o{ push_inscricoes : ativa
  personais ||--o{ assinatura_pagamentos : paga
  personais ||--o{ assinaturas_recorrentes : assina
  personais ||--o{ comprovantes : lanca
  personais ||--o{ pagadores : lembra
  personais ||--o{ acessos : gera
  personais ||--o{ avisos_enviados : recebe
  alunos ||--o{ pagamentos : deve
  alunos ||--o{ pausas : pausa
  alunos ||--o{ pacotes : compra
  alunos ||--o{ aulas : faz
  alunos ||--o{ horarios : ocupa
  alunos |o--o{ propostas : aceita
  assinaturas_recorrentes ||--o{ assinatura_pagamentos : cobra

  personais {
    int id PK
    text slug UK
    text email UK
    text senha_hash
    text plano
    text acesso_ate
    text agenda
    text proposta
    text modalidades
    text celular
    text novidades_em
    text contatos
  }
  alunos {
    int id PK
    int personal_id FK
    text token UK
    text whatsapp
    text status
    text modo
    int valor
    int dia_venc
    text mes_controle
    text anamnese
  }
  pagamentos {
    int id PK
    int aluno_id FK
    text mes
    text status
    text vencimento
    int valor_previsto
    text recebido_em
    int valor_recebido
    int cobrar_na_pausa
  }
  propostas {
    int id PK
    text token UK
    text conteudo
    text aceita_em
    text aceite_cpf
    text aceite_ip
  }
  assinatura_pagamentos {
    int id PK
    text plano
    text metodo
    int valor
    text status
    int aplicado
    text mp_pagamento
  }
  uso {
    text dia PK
    text tela PK
    int total
  }
  acessos {
    int id PK
    int personal_id
    text evento
    text ip
    text em
  }
```

As colunas completas e o significado de cada uma estão em [07-documentacao-tecnica.md](07-documentacao-tecnica.md#71-libbancojs--estrutura-do-banco). Não há chaves estrangeiras declaradas no banco: a integridade é mantida pelo código (exclusões em lote).

## 6.5 Comunicação entre componentes

- **Navegador → Worker:** `fetch('/api/...')` com JSON (`api()` em `public/js/comum.js`); erro HTTP vira `Error` com `status` e `dados`.
- **Worker → D1:** `env.DB.prepare(...).bind(...).first()/all()/run()` e `env.DB.batch([...])` (atômico).
- **Worker → Mercado Pago:** `chamarMP()` com `fetch`, token Bearer e chave de idempotência; erros viram `ErroMP`.
- **Mercado Pago → Worker:** `POST /api/assinatura/webhook`; o conteúdo do aviso nunca é confiado: o app busca o pagamento na API.
- **Worker → Workers AI:** `env.AI.run(modelo, { messages })`.
- **Worker → Web Push:** `fetch` para o endpoint do navegador com JWT VAPID e conteúdo cifrado.
- **Service worker → página:** compartilhamento de comprovantes via Cache Storage (`renova-comprovantes-compartilhados`).

## 6.6 Acoplamento e dependências

- `src/api.js` concentra quase toda a orquestração (cerca de 2.300 linhas) e depende de todos os módulos de `lib/` e de quatro módulos de `public/`. É o ponto de maior acoplamento.
- Módulos de `lib/` são majoritariamente puros e independentes entre si (`mensalidades` e `pacotes` dependem de `jornada`).
- `public/js/painel.js` (cerca de 3.000 linhas) concentra a interface do personal, com estado global em variáveis do módulo.
- Não há dependências npm em produção; as externas são carregadas por URL (Google Fonts, jsDelivr, SDK do Mercado Pago).

## 6.7 Persistência

- Tabelas criadas sozinhas no primeiro acesso (`prepararBanco()`), com `CREATE TABLE IF NOT EXISTS`, `ALTER TABLE ADD COLUMN` (erro ignorado se já existe) e conversões versionadas gravadas em `meta.versao` (versão atual: **15**).
- Valores monetários em centavos (`INTEGER`); datas como texto ISO; listas e estruturas como JSON em texto (`agenda`, `proposta`, `anamnese`, `conteudo`).
- Configuração da assinatura, chaves VAPID, lista e resultado das cópias ficam na tabela `meta`.
- Fotos dos personais em base64 na coluna `personais.foto`.

## 6.8 Segurança, autenticação e autorização (resumo)

Detalhado em [13-seguranca-governanca.md](13-seguranca-governanca.md).

| Ator | Autenticação | Autorização |
|---|---|---|
| Personal | e-mail + senha → cookie `sessao` (30 dias) | `personalLogado()`; dados filtrados por `personal_id`; 402 sem plano |
| Aluno | posse do link (`/a/<token>`, 96 bits) | acesso só ao próprio cartão |
| Aluno na proposta | posse do link (`/p/<token>`) | aceite único |
| Administração | `ADMIN_KEY` (≥ 20 caracteres) → cookie `admin` (12 h) | `adminLogado()` |
| Mercado Pago | assinatura `x-signature` (se `MP_WEBHOOK_SECRET`) | conteúdo conferido na API |

## 6.9 Escalabilidade e desempenho

- Workers escalam horizontalmente sem configuração; D1 é um banco único (escrita serializada).
- `GET /api/painel` lê todos os alunos, pagamentos, pausas, pacotes, aulas e horários do personal e calcula tudo em memória; com o limite de 500 alunos, cabe com folga [I].
- A sincronização de mensalidades grava só o que falta (normalmente nada).
- A cópia semanal lê o banco inteiro; o limite do KV é 25 MB por arquivo (fotos ficam fora).
- A rotina diária percorre só alunos com aniversário no dia.

## 6.10 Tratamento de erros

- Regras violadas lançam `Falha(mensagem, status, dados)`; `atenderApi()` converte em `{ erro, ...dados }` com o status.
- Falhas do Mercado Pago (`ErroMP`) viram 502 (ou 503 sem token configurado).
- Qualquer outro erro: 500 com mensagem genérica e `console.error` (aparece no Observability da Cloudflare).
- Lotes do D1 são atômicos: se uma parte falhar (ex.: comprovante repetido), nada entra.
- No navegador, erros aparecem como texto em `.erro[role=alert]`, e a tela rola até a mensagem.

## 6.11 Logs, monitoramento e observabilidade

- Logs do Worker (`console.log`/`console.error`) no painel da Cloudflare: erros de IA, Mercado Pago, push, cópias e avisos diários.
- Situação da última cópia de segurança registrada em `meta.ultimo_backup` e exibida na administração (com aviso de falha ou atraso).
- Não há alertas ativos (e-mail, Slack) nem métricas personalizadas. Ver [14](14-diagnostico-recomendacoes.md).

## 6.12 Decisões arquiteturais identificadas

| ID | Decisão | Motivo | Evidência |
|---|---|---|---|
| DA-01 | Hospedagem 100% gratuita na Cloudflare | Custo zero no início | `README.md`, `wrangler.jsonc` |
| DA-02 | Worker (não Pages) ligado ao GitHub, com deploy automático | Simplicidade | `README.md` |
| DA-03 | Sem framework e sem build | Manutenção simples, sem dependências | `package.json` |
| DA-04 | Aluno sem login | Menor atrito | `aluno.js`, `convite.js` |
| DA-05 | Pix estático do personal; sem processar pagamento do aluno | Não intermediar dinheiro de terceiros | `lib/pix.js` |
| DA-06 | Mensagens enviadas pelo WhatsApp do próprio personal | Gratuito e pessoal | `wa.me` |
| DA-07 | OCR no celular, sem enviar imagem | Privacidade e custo | `public/comprovante/` |
| DA-08 | Mercado Pago para a assinatura, Pix pago dentro do app | Não exigir conta no Mercado Pago | `lib/mercadopago.js` |
| DA-09 | Migrações só aditivas | Clientes em produção; nada pode ser perdido | `lib/banco.js` |
| DA-10 | Mensalidades geradas na leitura | Dispensa agendador por aluno | `sincronizar()` |
| DA-11 | Sem lojas de apps (PWA) | Decisão de produto | `instalar.js` |
| DA-12 | Cópia semanal no KV, sem fotos | Limite de 25 MB do KV | `lib/backup.js` |
| DA-13 | Google Analytics e Meta Pixel fora do painel; conversão enviada por página vazia em iframe | O painel tem dados de alunos, inclusive de saúde | `public/js/medicao.js`, `public/medicao.html` |
| DA-14 | Uso do painel e das páginas do aluno medido por contador próprio, só com totais; os números do Google são lidos pelo servidor | O endereço da página do aluno é um código de acesso e não pode ir a terceiros | `lib/uso.js`, `lib/analytics.js` |
