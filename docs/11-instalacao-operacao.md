# 11. Manual de Instalação e Operação

[← Manual do usuário](10-manual-usuario.md) · [Índice](README.md) · Próximo: [Testes e qualidade →](12-testes-qualidade.md)

## 11.1 Pré-requisitos

| Item | Para quê |
|---|---|
| Node.js **22 ou mais novo** | testes (`node:test`, `node:sqlite`) e servidor local |
| Git e acesso ao repositório `camillaizeki/Camilla-Izeki` | código |
| Conta Cloudflare | Worker, D1, KV, Workers AI, Cron |
| Conta Mercado Pago (aplicação Checkout Pro) | assinatura dos personais |
| Opcional: `npx wrangler` | operações no D1 (restauração, time travel) |

Não há dependências npm para instalar.

## 11.2 Ambiente de desenvolvimento

```bash
git clone https://github.com/camillaizeki/Camilla-Izeki.git
cd Camilla-Izeki
npm test                         # roda todos os testes
node testes/servidor-local.js    # abre o app em http://localhost:8788
```

O servidor local (`testes/servidor-local.js`) usa banco SQLite em memória (`testes/banco-falso.js`, mesma interface do D1), IA simulada e chave de administração `chave-local-de-teste-1234567890` (ou `ADMIN_KEY` do ambiente). Os dados somem ao parar o servidor.

**Mercado Pago simulado** (todo pagamento é aprovado; o Pix aprova na terceira conferência):

```bash
MP_SIMULADO=1 node testes/servidor-local.js
```

**Observação:** os cookies de sessão são `Secure`. Navegadores aceitam em `http://localhost`; clientes HTTP de script podem não reenviar o cookie (nesse caso, envie o cabeçalho `cookie` manualmente).

## 11.3 Estrutura de configuração (`wrangler.jsonc`)

| Chave | Valor | Observação |
|---|---|---|
| `name` | `renova-ai` | nome do Worker |
| `main` | `src/worker.js` | entrada |
| `compatibility_date` | `2026-11-01` | |
| `keep_vars` | `true` | preserva variáveis/segredos criados no painel a cada publicação |
| `assets.directory` | `./public` | binding `ASSETS` |
| `d1_databases` | binding `DB` | criado na publicação |
| `kv_namespaces` | binding `BACKUPS` | criado na publicação |
| `ai` | binding `AI` | Workers AI |
| `triggers.crons` | `0 11 * * *`, `0 6 * * SUN` | 8h e domingo 3h em Brasília |
| `previews` | `ai` (binding `AI`) e `d1_databases` (binding `DB` → banco `renova-ai-previa`) | configuração das **prévias** de branch; não herda nada de produção. Sem KV de cópias e sem segredos do Mercado Pago |

## 11.4 Variáveis de ambiente e segredos

Configure em **Cloudflare → Workers → renova-ai → Settings → Variables and Secrets** (tipo *Secret* para credenciais). **Nunca** coloque valores no código ou nesta documentação.

| Nome | Obrigatório | Uso |
|---|---|---|
| `ADMIN_KEY` | para usar `/admin` | chave da administração, 20+ caracteres; sem ela a área fica desligada |
| `MP_ACCESS_TOKEN` | para cobrar a assinatura | Access Token de produção (`TEST-...` abre o ambiente de testes) |
| `MP_PUBLIC_KEY` | para renovação automática | Public Key; sem ela, só Pix e cartão parcelado |
| `MP_WEBHOOK_SECRET` | recomendado | confere a assinatura `x-signature` dos avisos |
| `AI_MODEL` | opcional | modelo preferido do Workers AI |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | opcional | fixar as chaves do Web Push (senão são criadas e guardadas no banco) |
| `EMAIL_CONTATO` | opcional | contato no JWT VAPID (padrão: e-mail de suporte) |
| `GA_CREDENCIAL` | para a aba Visitas | JSON inteiro da conta de serviço do Google Cloud, só com acesso de leitor no Google Analytics (§11.12) |

## 11.5 Serviços externos

**Mercado Pago:**
1. Crie uma aplicação (Checkout Pro) em *Suas integrações*.
2. Cadastre o Access Token (`MP_ACCESS_TOKEN`) e a Public Key (`MP_PUBLIC_KEY`).
3. Em *Webhooks*, cadastre `https://<endereço>/api/assinatura/webhook` com **Pagamentos** e **Planos e assinaturas**; copie a assinatura secreta para `MP_WEBHOOK_SECRET`.
4. Mantenha o "parcelamento sem juros" desligado (juros com quem paga).
5. A conta precisa ter chave Pix cadastrada para gerar Pix.

**Web Push:** nada a configurar; as chaves VAPID nascem no primeiro uso.

**Workers AI:** ligado pelo binding; usa a cota gratuita.

## 11.6 Build e deploy (CI/CD)

- Não há etapa de build: o código é publicado como está.
- O Worker está ligado ao repositório GitHub pelo **Workers Builds** da Cloudflare: **cada merge na branch `main` publica automaticamente** (`wrangler deploy`). O status aparece como verificação "Workers Builds: renova-ai" no commit.
- **Prévias:** nas outras branches, o Workers Builds roda `npx wrangler preview` (Worker Previews, em beta na Cloudflare). Cada branch ganha um endereço próprio, sob o mesmo Worker, com a configuração do bloco `previews` do `wrangler.jsonc`. O comando exige esse bloco; sem ele, o build da branch falha (aconteceu nos PRs #28 a #31). [C]
- Fluxo recomendado: branch → pull request → `npm test` → testar no endereço da prévia → merge (squash) → acompanhar o build → conferir o app no ar.
- As tabelas e conversões de banco rodam sozinhas no primeiro acesso depois da publicação (`prepararBanco()`).
- O GitHub Actions roda `npm test` em todo pull request e na `main` (`.github/workflows/testes.yml`); uma falha ainda não bloqueia o merge [ver [14](14-diagnostico-recomendacoes.md), D-02].

## 11.7 Ambientes

| Ambiente | Como |
|---|---|
| Local | `node testes/servidor-local.js` (banco em memória) |
| Produção | Worker `renova-ai` (`https://renova-ai.apprenova.workers.dev`) |
| Prévia (por branch) | `npx wrangler preview` no Workers Builds; endereço próprio por branch; banco D1 `renova-ai-previa`, **só com dados de teste**, compartilhado entre as prévias; agendador (aniversário, cópias), assinatura e `/admin` desligados (crons não rodam em prévias; sem segredos do Mercado Pago e sem `ADMIN_KEY`) |
| Homologação | é feita na prévia do PR (linha acima). Assinatura, administração e agendador não funcionam nela: conferir no local, com `MP_SIMULADO=1` ou token `TEST-` |

## 11.8 Monitoramento

- **Logs:** Cloudflare → Workers → renova-ai → **Observability** (erros de IA, Mercado Pago, push, cópias, avisos diários).
- **Administração:** Resumo mostra pagamentos pendentes/divergentes, estornos, situação da última cópia (aviso se falhou ou atrasou).
- **Builds:** verificação no commit do GitHub e no painel da Cloudflare.

## 11.9 Diagnóstico de problemas

| Sintoma | Causa provável | Ação |
|---|---|---|
| "O banco de dados ainda não foi ligado a este app" | binding `DB` ausente | conferir `wrangler.jsonc` e o painel |
| "A área de administração ainda não foi configurada" | `ADMIN_KEY` ausente ou curta | criar o segredo |
| Planos com "pagamento sendo ativado" | `MP_ACCESS_TOKEN` ausente | cadastrar o token |
| Renovação automática não aparece | `MP_PUBLIC_KEY` ausente ou personal já tem uma ativa | cadastrar a chave |
| Pagamento aprovado não liberou | aviso não chegou | **Admin → Pagamentos → Conferir**; checar webhook e `MP_WEBHOOK_SECRET` |
| "Aviso não reconhecido" (401) no webhook | segredo errado | atualizar `MP_WEBHOOK_SECRET` |
| "A IA chegou ao limite gratuito de hoje" | cota diária | aguardar o dia seguinte |
| Notificações não chegam | permissão negada, iPhone fora da tela de início, inscrição expirada | desativar e ativar de novo; "Enviar um teste" |
| Cópia de segurança falhou | KV ausente ou cópia > 24 MB | ver aviso no Resumo; considerar R2 |
| Convite "terminando de configurar" | personal presencial não decidiu a agenda | personal conclui o primeiro acesso |
| Build da branch falha com "missing a `previews` block" | bloco `previews` ausente no `wrangler.jsonc` | manter o bloco; um binding novo de produção também precisa entrar nele, apontando para um recurso de teste |

## 11.10 Procedimentos de recuperação

**Últimos 7 dias no plano gratuito (Time Travel do D1):**

```bash
npx wrangler d1 list
npx wrangler d1 time-travel restore <NOME_DO_BANCO> --timestamp=<AAAA-MM-DDTHH:MM:SSZ>
```

**Cópia semanal (até 8 semanas):**

```bash
# 1. Baixe em /admin → Configuração → Cópias de segurança (renova-ai-backup-AAAA-MM-DD.json)
node scripts/restaurar-backup.mjs renova-ai-backup-AAAA-MM-DD.json
npx wrangler d1 execute <NOME_DO_BANCO> --remote --file=renova-ai-backup-AAAA-MM-DD.sql
```

A restauração **substitui os dados atuais** de cada tabela pelos da cópia; sessões não são restauradas (todos entram de novo) e as **fotos atuais são mantidas** (a cópia não as contém). Faça uma cópia "agora" antes de restaurar.

**Personal sem senha e sem código:** Admin → Usuários → ficha → gerar código de recuperação e enviar ao personal por canal confiável.

## 11.11 Procedimentos de atualização

1. Mudança de estrutura do banco: só acrescentar (ver [07](07-documentacao-tecnica.md#71-libbancojs--estrutura-do-banco)); nova versão em `CONVERSOES`; testar migração a partir da versão anterior.
2. Nova versão dos termos: alterar `public/termos.html`/`privacidade.html` e `VERSAO_TERMOS` em `src/api.js` (todos aceitam de novo).
3. Preços: Admin → Configuração (sem publicação).
4. Modelos de IA desativados: atualizar `MODELOS` em `src/api.js` ou definir `AI_MODEL`.
5. Bibliotecas de OCR/PDF: versões fixas em `public/comprovante/leitura.js`.
6. Antes de publicar: `npm test` e conferência manual no servidor local; depois do merge, acompanhar o build e abrir o app.
7. Atualizar esta documentação no mesmo pull request.

## 11.12 Ligar o Google Analytics e o Meta Pixel

**Google Analytics: ligado** (24/12/2026), propriedade "Renova.AI" na conta Google do Renova.AI, fluxo "Página de vendas", `GA4_ID` em `public/js/medicao.js`. Na métrica otimizada do Google ficam ligadas só **rolagens** (chegou ao fim da página) e **cliques de saída** (links para outros sites); busca no site, formulários, vídeos e downloads ficam desligados. Além delas, entram a visita e as ações da tabela abaixo. Ligar outra coleta exige rever a Política de privacidade (seção 7).

Carrega sem aviso prévio, por legítimo interesse ([13 §13.2](13-seguranca-governanca.md#132-conformidade-com-a-lgpd)); a pessoa desliga na Política de privacidade, seção 12 (`botaoDeMedicao()`).

**Números na administração (aba Visitas).** Para ligar a leitura, uma vez só:

1. No Google Cloud, com a conta Google do Renova.AI, crie um projeto e ative a "Google Analytics Data API".
2. Crie uma conta de serviço, sem papéis no projeto, e baixe uma chave JSON.
3. No Google Analytics, em Administrador › Gerenciamento de acesso à propriedade, adicione o e-mail da conta de serviço como **Leitor**.
4. Na Cloudflare, no Worker `renova-ai`, em Settings › Variables and Secrets, crie o segredo `GA_CREDENCIAL` com o conteúdo inteiro do JSON. Depois, apague o arquivo do computador.

A chave nunca entra no repositório. Para trocar, crie outra, atualize o segredo e apague a antiga no Google Cloud. Localmente, `GA_SIMULADO=1 node testes/servidor-local.js` mostra a aba com números inventados.

**Meta Pixel: desligado.** Serve a anúncios pagos e exige aceite. Para ligar, no mesmo pull request:

1. Preencha `META_PIXEL_ID` em `public/js/medicao.js`. É código público, não segredo.
2. Crie o aviso com "Recusar" e "Aceitar" para quem chega de anúncio pago; o aceite grava `renova-anuncios` = `sim` (`CHAVE_ANUNCIOS`), sem o qual o Pixel não carrega.
3. Cite o Meta Pixel em `public/privacidade.html` (seções 7 e 12) e troque a data da versão. O teste `vendas.test.js` falha enquanto isso não for feito.
4. Envie a conversão do painel também a quem aceitou o Pixel: hoje `registrarConversao()` exige o cookie `_ga`.
5. Decida se muda também `VERSAO_TERMOS` em `src/api.js` (todos os personais aceitam de novo) [V].

Conferência depois de publicar: abra a página e veja a visita no relatório "Tempo real" do Google. `VERSAO_TERMOS` não mudou com o Google Analytics: a medição alcança só quem visita a página de vendas.

| Ação | Google Analytics | Meta Pixel |
|---|---|---|
| Toque em "Testar grátis" | `clique_testar` | `Lead` |
| Toque em "Ver planos" | `clique_ver_planos` | `ViewContent` |
| Toque em "Assinar" | `clique_assinar` | `AddToCart` |
| Toque em "Instalar o app" | `clique_instalar` | `CustomizeProduct` |
| Contato por WhatsApp ou e-mail | `clique_contato` | `Contact` |
| Conta criada | `sign_up` | `CompleteRegistration` |
| Assinatura confirmada com a tela aberta | `assinatura_paga` | `Subscribe` |

Limite: o Pix confirmado com o app fechado e as renovações não geram evento; a receita correta está em Admin › Resumo.

Para mudar o endereço do site, troque `renova-ai.apprenova.workers.dev` em `public/index.html`, `public/robots.txt` e `public/sitemap.xml`.
