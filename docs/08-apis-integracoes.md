# 8. APIs e Integrações

[← Documentação técnica](07-documentacao-tecnica.md) · [Índice](README.md) · Próximo: [Inteligência artificial →](09-inteligencia-artificial.md)

Toda a API fica em `src/api.js` sob o prefixo `/api/`. Não há versionamento de rota (`/v1`): o front-end é publicado junto com o servidor. Os exemplos usam dados fictícios.

## 8.1 Convenções gerais

| Item | Regra |
|---|---|
| Formato | JSON (`content-type: application/json; charset=utf-8`), `cache-control: no-store` |
| Corpo | até 800 KB; JSON inválido → 400 "Não entendi os dados enviados." |
| Valores | dinheiro em **centavos** (inteiro); datas `AAAA-MM-DD`; meses `AAAA-MM`; horário de Brasília |
| Autenticação do personal | cookie `sessao` (HttpOnly, Secure, SameSite=Lax, 30 dias) |
| Autenticação da administração | cookie `admin` (HttpOnly, Secure, SameSite=Strict, `Path=/api/admin`, 12 h) |
| Erro | `{ "erro": "mensagem para a pessoa", ...dados }` com o status HTTP |

**Códigos de retorno usados:**

| Código | Quando |
|---|---|
| 200 | sucesso |
| 400 | entrada inválida (mensagem diz qual campo) |
| 401 | sem sessão / credencial errada |
| 402 | teste ou plano vencido (`{ travado: true, assinatura }`) |
| 403 | conta suspensa (assinatura) |
| 404 | não encontrado |
| 409 | conflito (WhatsApp repetido, horário ocupado, mês já pago, comprovante repetido, proposta já aceita, alunos fora da grade) |
| 410 | proposta vencida |
| 413 | corpo grande demais |
| 423 | convite em espera (personal configurando a agenda) |
| 500 | erro inesperado |
| 502 / 503 | falha ou ausência de configuração do Mercado Pago; IA indisponível |

## 8.2 Endpoints

Legenda de autenticação: **P** = personal logado e com acesso; **P\*** = personal logado, mesmo sem plano ("livre"); **Púb** = público; **Adm** = administração; **MP** = Mercado Pago.

### 8.2.1 Conta (F01, F02, F03, F22)

| Método e URL | Aut. | Corpo / parâmetros | Resposta | Regras |
|---|---|---|---|---|
| `POST /api/conta/criar` | Púb | `{ nome, email, senha, slug, aceiteTermos: true, celular?, novidades? }` | `{ ok, codigo }` + cookie | RN-41, RN-49, RN-59 |
| `POST /api/conta/entrar` | Púb | `{ email, senha }` | `{ ok }` + cookie; 401 | RN-44 |
| `POST /api/conta/sair` | — | — | `{ ok }`, cookie apagado | |
| `POST /api/conta/redefinir` | Púb | `{ email, codigo, senha }` | `{ ok, codigo }` + cookie; 401 | RN-46 |
| `POST /api/conta/recuperacao` | P\* | — | `{ codigo }` | RN-46 |
| `POST /api/conta/termos` | P\* | `{ aceite: true }` | `{ versao, aceitosEm }` | RN-41 |
| `PUT /api/conta/contato` | P\* | `{ celular?, novidades? }`; vazio só encerra o pedido | `{ celular, novidades }` | RN-59 |
| `PUT /api/conta` | P | `{ nome, pixTipo, pixChave, pixNome, pixCidade, tom }` | `{ ok }` | RN-25 |
| `PUT /api/conta/modalidades` | P | `{ modalidades: 'presencial' \| 'online' \| 'ambos' }` | `{ modalidades }` | RN-33 |
| `PUT /api/conta/anamnese` | P | `{ ativa: boolean }` | `{ anamneseAtiva }` | RN-34 |
| `PUT /api/conta/agenda` | P | `{ duracao, vagas, dias: { "1": [["06:00","12:00"]] }, avulsos?: { "2": ["07:30"] }, tirarForaDaGrade? }` | `{ agenda, removidos }` (compromissos e faixas salvos são mantidos); 409 `{ codigo: 'fora_da_grade', afetados, compromissos }` | RN-31 |
| `PUT /api/conta/agenda/compromissos` | P | `{ compromissos: [{ dia, hora, nome }] }` (lista inteira) | `{ agenda }`; 400 sem grade ou dado inválido; 409 `{ codigo: 'ocupado' }` se um compromisso novo cai em horário com aluno | RN-51 |
| `PUT /api/conta/agenda/faixas` | P | `{ faixas: [{ nome, ate }] }` (o último `ate` é ignorado: vai até 24:00) | `{ agenda }`; 400 sem grade ou dado inválido | RN-52 |
| `PUT /api/conta/agenda/uso` | P | `{ usa: boolean }` | `{ usaAgenda }` | RN-31 |
| `PUT /api/conta/proposta` | P | modelo da proposta (ver F16) | `{ proposta }` | RN-35 |
| `GET /api/conta/exportar?formato=completo\|alunos\|pagamentos` | P\* | — | arquivo JSON ou CSV (anexo) | RN-43 |
| `POST /api/conta/excluir` | P\* | `{ senha, confirmo: true, motivo?, detalhe? }` | `{ ok }`, cookie apagado; 502 se o Mercado Pago falhar | RN-42 |

Exemplo `POST /api/conta/criar`:

```json
// requisição
{ "nome": "Rafa Lima", "email": "rafa@exemplo.com", "senha": "senha-forte-1", "slug": "rafa", "aceiteTermos": true }
// resposta 200
{ "ok": true, "codigo": "K7QM-2XPA-9TRB" }
// resposta 400
{ "erro": "Esse link já está em uso. Escolha outro." }
// resposta 400, e-mail já cadastrado (o painel abre a tela de entrar)
{ "erro": "Já existe uma conta com esse e-mail.", "contaExiste": true }
```

### 8.2.2 Painel e alunos (F04, F06–F11)

| Método e URL | Aut. | Corpo / parâmetros | Resposta |
|---|---|---|---|
| `GET /api/painel` | P | — | personal, hoje, resumo, financeiro, alunos, agenda, frases, propostas (ver exemplo) |
| `POST /api/alunos` | P | `{ nome, whatsapp, modo, valor, diaVenc?, pacoteAulas?, pacotePago?, primeiroMes?, dataInicio?, modalidade?, nascimento?, propostaId? }` | `{ ok, id }` |
| `PUT /api/alunos/:id` | P | mesmos campos + `status`, `baseMeses` | `{ ok }` |
| `DELETE /api/alunos/:id` | P | — | `{ ok }` |
| `GET /api/alunos/:id/mensalidades` | P | — | `{ mensalidades, pacotes, aulas, anamnese }` |
| `POST /api/alunos/:id/mensalidades/:mes` | P | `{ acao: 'pagar', data?, valor?, seNaoPago? }` \| `{ acao: 'reabrir' }` \| `{ acao: 'dispensar' }` | `{ ok }` ou `{ ok, jaPago: true }` |
| `POST /api/alunos/:id/pausas` · `PUT/DELETE .../pausas/:pid` | P | `{ inicio, fim?, cobrar }` | `{ ok }` |
| `POST /api/alunos/:id/aulas` · `DELETE .../aulas/:aid` | P | `{ data? }` | `{ ok, id }` |
| `POST /api/alunos/:id/pacotes` · `PUT/DELETE .../pacotes/:kid` | P | `{ aulas, valor, data? }` | `{ ok }` |
| `PUT /api/alunos/:id/horarios` | P | `{ horarios: [{ dia, hora }] }` | `{ ok }`; 409 `{ codigo: 'ocupado' \| 'fora' }` |
| `DELETE /api/alunos/:id/saude` | P | — | `{ ok }` |
| `POST /api/alunos/:id/lembrado` | P | — | `{ ok }` |

Exemplo `POST /api/alunos/12/mensalidades/2026-12`:

```json
// requisição
{ "acao": "pagar", "data": "2026-12-06", "valor": 25000 }
// resposta 200
{ "ok": true }
// lançamento de vários meses quando o mês já estava pago
{ "ok": true, "jaPago": true }
// erro 400
{ "erro": "A data do recebimento não pode ser no futuro." }
```

Trecho da resposta de `GET /api/painel`:

```json
{
  "personal": { "nome": "Rafa Lima", "slug": "rafa", "usaAgenda": true, "modalidades": "ambos",
                "assinatura": { "situacao": "teste", "liberado": true, "plano": "teste", "diasRestantes": 5 },
                "termosPendentes": false },
  "hoje": "2026-12-06",
  "resumo": { "recebido": 110000, "pendente": 0, "atrasado": 53000 },
  "financeiro": { "meses": [{ "mes": "2026-12", "recebido": 110000, "previsto": 163000, "pagas": 2, "total": 4 }],
                  "atual": 11, "aVencer": 0, "emAtraso": 53000,
                  "alunos": { "ativos": 4, "pausados": 1, "inadimplentes": 2, "inativos": 0 } },
  "alunos": [{ "id": 1, "nome": "Ana Souza", "status": "ativo", "modo": "mensal", "valor": 25000, "diaVenc": 5,
               "filtro": "atrasado", "situacao": "aguardando", "meses": 11, "abertas": [{ "mes": "2026-12", "situacao": "atrasado" }],
               "modalidade": "presencial", "horarios": [{ "dia": 1, "hora": "06:00" }] }],
  "agenda": { "livres": 7, "vagas": 8, "conflitos": [], "semHorario": [] },
  "frases": [], "propostas": []
}
```

### 8.2.3 Comprovantes (F13)

| Método e URL | Aut. | Corpo | Resposta |
|---|---|---|---|
| `GET /api/comprovantes` | P | — | `{ pagadores: [{ nome, alunoId }] }` |
| `POST /api/comprovantes/verificar` | P | `{ chave: { tipo: 'e2e' \| 'aproximada', hash } }` | `{ duplicado: null \| { data, alunoNome } }` |
| `POST /api/comprovantes` | P | `{ alunoId, mes \| null, valor, data, chave?, lembrarPagador? }` | `{ ok, aluno, referente }`; 409 repetido ou mês já pago |

O `hash` é SHA-256 em hexadecimal (64 caracteres) calculado no celular; o servidor nunca recebe o ID Pix nem a imagem.

### 8.2.4 Propostas (F16)

| Método e URL | Aut. | Corpo | Resposta |
|---|---|---|---|
| `POST /api/propostas` | P | `{ alunoId? , nome?, whatsapp?, modalidade, destaque?, diaVenc?, observacao? }` | `{ id, token }`; 409 `modelo_incompleto` |
| `DELETE /api/propostas/:id` | P | — | `{ ok }` |
| `DELETE /api/propostas/:id/imagem` | P | — | `{ ok }` |
| `GET /api/proposta/:token` | Púb | — | `{ proposta, situacao, dono, aceite (CPF mascarado), cadastro }` |
| `POST /api/proposta/:token/aceite` | Púb | `{ nome, cpf, imagem, aceite: true }` | `{ ok }`; 409 já aceita; 410 vencida |

### 8.2.5 Frases, foto e IA (F12, F19)

| Método e URL | Aut. | Corpo | Resposta |
|---|---|---|---|
| `POST /api/frases` · `PUT/DELETE /api/frases/:id` | P | `{ texto, origem? }` · `{ ativa }` | `{ ok }` |
| `PUT /api/foto` | P | `{ foto: "data:image/jpeg;base64,..." }` (≤ 600 mil caracteres) | `{ ok }` |
| `GET /api/foto/:slug` | Púb | — | imagem JPEG (cache 5 min) |
| `POST /api/ia/frases` | P | `{ tom }` | `{ frases: [...] }`; 503 |
| `POST /api/ia/lembrete` | P | `{ alunoId }` | `{ texto }`; 503 |

### 8.2.6 Convite e página do aluno (F05, F18)

| Método e URL | Aut. | Corpo | Resposta |
|---|---|---|---|
| `GET /api/convite/:slug` | Púb | — | `{ personal, anamnese, modalidades, agenda: { duracao, livres, grade } \| null }` ou `{ personal, configurando: true }` |
| `POST /api/convite/:slug/verificar` | Púb | `{ whatsapp }` | `{ ok }`; 400 formato; 409 já cadastrado |
| `POST /api/convite/:slug` | Púb | `{ nome, whatsapp, aceite: true, tipo, modalidade, horarios, mesInicio?, mesesPausa?, diaVenc?, nascimento?, anamnese?, proposta? }` | `{ token }`; 409; 423 |
| `GET /api/aluno/:token` | Púb | — | `{ nome, personal, status, meses, sequencia, selo, situacao, nomeAlvo, fases, valor, modo, pix, frases, ... }` |
| `POST /api/aluno/:token/paguei` | Púb | — | `{ ok }` |

### 8.2.7 Notificações (F17)

| Método e URL | Aut. | Corpo | Resposta |
|---|---|---|---|
| `GET /api/notificacoes/chave` | P\* | — | `{ chave }` (VAPID pública) |
| `POST /api/notificacoes` | P\* | inscrição do navegador `{ endpoint, keys: { p256dh, auth }, aparelho }` | `{ ok }` |
| `DELETE /api/notificacoes` | P\* | `{ endpoint }` | `{ ok }` |
| `POST /api/notificacoes/teste` | P\* | — | `{ enviadas, aparelhos }`; 400/502 |

### 8.2.8 Assinatura (F20)

| Método e URL | Aut. | Corpo | Resposta |
|---|---|---|---|
| `GET /api/assinatura` | P\* | — | `{ nome, email, assinatura, planos, configurado, recorrenteDisponivel, chavePublica, recorrente, pagamentos }` |
| `POST /api/assinatura/checkout` | P\* | `{ plano, metodo: 'pix' \| 'cartao' }` | Pix: `{ id, valor, pix: { copiaECola, qrBase64, expiraEm } }`; cartão: `{ id, url }` |
| `POST /api/assinatura/verificar` | P\* | `{ id }` | `{ status, assinatura }` |
| `POST /api/assinatura/recorrente` | P\* | `{ plano, token }` (token do cartão gerado pelo SDK) | `{ recorrente, assinatura }` |
| `POST /api/assinatura/recorrente/cancelar` | P\* | — | `{ ok, assinatura }` |
| `POST /api/assinatura/recorrente/verificar` | P\* | — | `{ recorrente, assinatura }` |
| `POST /api/assinatura/webhook` | MP | `{ type, data: { id } }` ou query `type`/`topic` e `data.id`/`id` | `{ ok }`; 401 assinatura inválida |
| `GET /api/planos` | Púb | — | `{ diasTeste, planos }` (mesma tabela de `/api/assinatura`; usada pela página de vendas) |

Exemplo de aviso do Mercado Pago tratado:

```json
{ "type": "payment", "data": { "id": "1234567890" } }
```

O app ignora o conteúdo e consulta `GET /v1/payments/1234567890`. Tipos aceitos: `payment`, `subscription_preapproval`, `subscription_authorized_payment`; os demais recebem 200 sem efeito.

### 8.2.9 Administração (F21, F23)

| Método e URL | Aut. | Corpo | Resposta |
|---|---|---|---|
| `POST /api/admin/entrar` · `POST /api/admin/sair` | Púb / Adm | `{ chave }` | `{ ok }` + cookie |
| `POST /api/admin/codigo` | Adm (ou `chave` no corpo) | `{ email }` | `{ nome, email, codigo }` |
| `GET /api/admin/resumo` | Adm | — | indicadores, exclusões, situação da cópia, `estornados30` |
| `GET /api/admin/usuarios` | Adm | — | `{ usuarios }`, com `celular`, `novidades`, `ativos`, `momento` e `contatos` (RN-60) |
| `PUT /api/admin/usuarios/:id` | Adm | `{ acao: 'dias' \| 'ate' \| 'cortesia' \| 'bloquear' \| 'contato' \| 'cancelarRenovacao' \| 'conferirRenovacao', ... }`; `contato` leva `tipo` (`boas_vindas`, `parado`, `teste_acabando`, `teste_acabou`, `novidade` ou `livre`) e, para desfazer, `desfazer: true` | `{ usuario }` |
| `POST /api/admin/usuarios/:id/pagamento` | Adm | `{ plano, valor, observacao? }` | `{ usuario }` |
| `GET /api/admin/pagamentos?todos=1` | Adm | — | `{ pagamentos }` (até 300) |
| `POST /api/admin/pagamentos/:id/verificar` | Adm | — | `{ status }` |
| `GET/PUT /api/admin/config` | Adm | preços, `diasTeste`, `descontoPix`, `parcelasMax` | `{ config, planos, configurado, avisoProtegido, chavePublica }` |
| `GET /api/admin/backups` · `POST` · `GET /api/admin/backups/:data` | Adm | — | lista / nova cópia / arquivo JSON |
| `GET /api/admin/visitas?dias=<1\|7\|28\|90>` | Adm | — | `{ dias, analytics: { configurado, erro?, agora, totais, anterior, porDia, origens, videos, acoes, cidades, aparelhos, horas }, uso: { painel, alunos } }` |
| `POST /api/uso` | Púb (telas do aluno) / P\* (telas do painel) | `{ tela }` | `{ ok }`; soma uma abertura (RN-57) |

### 8.2.10 Rotas fora de `/api`

| Rota | Comportamento |
|---|---|
| `GET /c/:slug`, `/a/:token`, `/p/:token` | entregam `convite.html`, `aluno.html`, `proposta.html` |
| `GET /insta` | link curto do perfil do Instagram: redireciona (302) para `/?utm_source=instagram&utm_medium=bio&utm_content=bio` |
| `GET /video/:nome` | vídeo da página de vendas (`public/vendas/<nome>.mp4`), com suporte a pedidos de trecho (`Range` → 206), que o Safari exige |
| `POST /comprovante` | alvo do compartilhamento do Android; sem service worker, redireciona (303) para `/painel?comprovante=reenviar` |
| `/painel?criar=1` | abre o painel no formulário de criar conta |
| `/painel?plano=<mensal\|trimestral\|semestral\|anual>` | depois de criar a conta ou entrar, mostra os planos com esse já escolhido |
| `/medicao?evento=<cadastro\|assinatura>` | página vazia que registra a conversão de quem foi medido na página de vendas e não desligou (RN-54) |
| demais | arquivos de `public/` |

## 8.3 Integrações externas

| ID | Serviço | Uso | Autenticação | Timeout / retentativa | Falha |
|---|---|---|---|---|---|
| RI-01 | Mercado Pago (`api.mercadopago.com`) | `POST /v1/payments` (Pix), `POST /checkout/preferences`, `GET /v1/payments/:id`, `GET /v1/payments/search`, `POST/GET/PUT /preapproval`, `GET /authorized_payments/*` | `MP_ACCESS_TOKEN` (Bearer); `x-idempotency-key` | Sem timeout explícito (limite do Worker); sem retentativa automática; conferência repetida pelo navegador (5 s/8 s) e pela administração | `ErroMP` → 502; sem token → 503 "em configuração" |
| RI-01 | Mercado Pago SDK JS v2 (`sdk.mercadopago.com`) | formulário de cartão (Bricks) no navegador | `MP_PUBLIC_KEY` | — | mensagem para pagar com Pix |
| RI-02 | Workers AI | `env.AI.run()` | binding | tenta o modelo seguinte se um falhar | 503 com mensagem (inclui limite diário gratuito) |
| RI-03 | Serviços de Web Push | `POST` no endpoint da inscrição | JWT VAPID | sem retentativa; 404/410 apagam a inscrição | registrado no log; aviso do dia liberado para nova tentativa se nenhum aparelho recebeu |
| RI-04 | jsDelivr | pdf.js e Tesseract.js | — | nova tentativa no próximo uso | "Sem internet para carregar o leitor" |
| RI-05 | WhatsApp | links `https://wa.me/<número>?text=` | — | — | — |
| RI-06 | Padrão Pix (BR Code) | geração local do código | — | — | — |
| RI-07 | Google Fonts | fontes | — | — | usa fonte do aparelho |
| RI-09 | Google Analytics Data API (`analyticsdata.googleapis.com`) | `batchRunReports` e `runRealtimeReport` da propriedade da página de vendas | conta de serviço só de leitura (`GA_CREDENCIAL`) | sem retentativa; relatórios guardados por 5 min | mensagem na aba Visitas; o contador continua |

**Segredos e variáveis** (configurados na Cloudflare, nunca no código): `ADMIN_KEY`, `MP_ACCESS_TOKEN`, `MP_PUBLIC_KEY`, `MP_WEBHOOK_SECRET`, opcionais `AI_MODEL`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `EMAIL_CONTATO`, `GA_CREDENCIAL`. Detalhes em [11](11-instalacao-operacao.md#114-variáveis-de-ambiente-e-segredos).
