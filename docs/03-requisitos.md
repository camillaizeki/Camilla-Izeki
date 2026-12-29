# 3. Engenharia de Requisitos

[← Funcionalidades](02-funcionalidades.md) · [Índice](README.md) · Próximo: [Regras de negócio →](04-regras-negocio.md)

Requisitos **recuperados do código** (engenharia reversa): não havia documento de requisitos anterior. Identificadores: **RF** (funcional), **RNF** (não funcional), **RI** (integração). As regras de negócio (**RN**) estão em [04-regras-negocio.md](04-regras-negocio.md). Situação: **Implementado**, **Parcial** ou **Lacuna**. Testes citados ficam em `testes/` (ver [12](12-testes-qualidade.md)).

## 3.1 Requisitos funcionais

### Conta e acesso (F01, F02, F20)

| ID | Descrição | Finalidade | Critério de aceitação | Depende de | Evidência | Situação |
|---|---|---|---|---|---|---|
| RF-01 | O personal cria conta com nome, e-mail, senha, link de convite e aceite dos termos | Identificar o personal | Conta criada com teste grátis, frases padrão e código de recuperação; e-mail e link únicos; e-mail já cadastrado leva à tela de entrar, com o e-mail preenchido | RN-41, RN-49 | `conta/criar` · `api.test.js`, `dados-e-termos.test.js` | Implementado |
| RF-02 | O personal entra e sai com e-mail e senha | Proteger os dados | Sessão de 30 dias em cookie HttpOnly; mensagem única para e-mail/senha errados | RF-01 | `conta/entrar`, `conta/sair` · `api.test.js` | Implementado |
| RF-03 | O personal redefine a senha com o código de recuperação | Recuperar acesso sem e-mail | Código válido troca a senha, encerra sessões e gera novo código | RN-46 | `conta/redefinir` · `api.test.js` | Implementado |
| RF-04 | O personal gera um novo código de recuperação | Repor código perdido | Código antigo deixa de valer | RN-46 | `conta/recuperacao` | Implementado |
| RF-05 | O personal aceita nova versão dos termos antes de usar o painel | Consentimento atualizado | Com `VERSAO_TERMOS` nova, só a tela de aceite aparece | RN-41 | `conta/termos` · `dados-e-termos.test.js` | Implementado |
| RF-06 | O painel trava sem acesso pago e mostra os planos | Monetização | HTTP 402 nas rotas não livres; alunos e links seguem | RN-38 | `personalLogado()` · `assinatura.test.js` | Implementado |

### Alunos e cadastro (F03–F06)

| ID | Descrição | Finalidade | Critério de aceitação | Depende de | Evidência | Situação |
|---|---|---|---|---|---|---|
| RF-07 | O personal informa como atende (presencial, online, os dois) | Separar regras por modalidade | Escolha obrigatória no primeiro acesso, alterável na aba Novos | RN-33 | `conta/modalidades` · `modalidade.test.js` | Implementado |
| RF-08 | O personal cadastra aluno com WhatsApp único, forma de cobrança, aniversário e início dos treinos | Controle sem depender do convite | Aluno ativo; validações de RN-26 e RN-48 | RN-26, RN-48 | `POST /api/alunos` · `api.test.js` | Implementado |
| RF-09 | O personal edita, inativa, reativa e exclui alunos | Manter o cadastro | Regras de RN-13, RN-14 e RN-15; exclusão apaga dados ligados | RN-13–15 | `PUT/DELETE /api/alunos/:id` | Implementado |
| RF-10 | O aluno se cadastra pelo link de convite, sem conta | Reduzir trabalho do personal | Aluno `novo` criado; funciona com e sem anamnese e agenda | RN-27–29 | `convite.js`, `POST /api/convite/:slug` · `revisao.test.js`, `agenda.test.js` | Implementado |
| RF-11 | O convite confere o WhatsApp na primeira etapa | Evitar descobrir o erro no fim | Formato e duplicidade avisados antes da anamnese | RN-26 | `POST /api/convite/:slug/verificar` · `revisao.test.js` | Implementado |
| RF-12 | O personal confirma (com forma de cobrança) ou recusa cadastros | Validar quem entrou | Confirmação torna `ativo`; recusa apaga e libera vaga | RN-15 | `abaNovos()` | Implementado |

### Financeiro (F07–F11, F13)

| ID | Descrição | Finalidade | Critério de aceitação | Depende de | Evidência | Situação |
|---|---|---|---|---|---|---|
| RF-13 | O sistema gera as mensalidades mensais de cada aluno ativo | Não depender de lançamento manual | Uma por aluno e mês, com vencimento correto | RN-01, RN-02, RN-08 | `faltantes()` · `logica.test.js` | Implementado |
| RF-14 | O personal marca mensalidade como paga em um toque e pode desfazer | Baixa rápida | Pago com data de hoje e valor previsto; "Desfazer" reabre | RN-07, RN-12 | `marcarPago()` · `comprovantes.test.js` | Implementado |
| RF-15 | O personal lança recebimento com outra data/valor, corrige, dispensa e volta a cobrar | Refletir a realidade | Ações `pagar`, `reabrir`, `dispensar` | RN-05, RN-10–12 | `POST /api/alunos/:id/mensalidades/:mes` · `revisao.test.js` | Implementado |
| RF-16 | O personal lança vários meses de uma vez, inclusive adiantados | Quem paga trimestre/semestre | 1–12 meses; não altera mês já pago | RN-09, RN-10 | `folhaPagar()` · `revisao.test.js`, `logica.test.js` | Implementado |
| RF-17 | O personal registra pausas com ou sem cobrança | Não cobrar indevidamente | Sem sobreposição; mensalidades ajustadas | RN-04, RN-18 | rota `pausas` · `logica.test.js` | Implementado |
| RF-18 | O personal controla alunos por pacote de aulas | Outra forma de cobrança | Saldo, devendo, fim do pacote, faturamento | RN-16, RN-17 | `lib/pacotes.js` · `pacotes.test.js` | Implementado |
| RF-19 | O painel mostra o dashboard do mês e a navegação de 12 meses | Visibilidade financeira | Recebido pela data real; previsto; a vencer; em atraso; por modalidade | RN-07, RN-09 | `GET /api/painel` · `logica.test.js`, `modalidade.test.js` | Implementado |
| RF-20 | O personal filtra e busca alunos; os números do Início batem com os filtros | Achar quem precisa de atenção | Filtros pago, pendente, atrasado, pausado, ativos | — | `noFiltro()` | Implementado |
| RF-21 | O personal dá baixa a partir do comprovante lido no celular | Economizar conferência | Identifica aluno, bloqueia repetido, baixa mês ou pacote | RN-47, RI-04 | `public/comprovante/` · `comprovantes.test.js`, `comprovante-leitura.test.js` | Implementado |

### Relacionamento e jornada (F12, F15–F19)

| ID | Descrição | Finalidade | Critério de aceitação | Depende de | Evidência | Situação |
|---|---|---|---|---|---|---|
| RF-22 | O personal envia lembretes pelo WhatsApp a partir de uma fila | Lembrar sem constranger | Fila com quem está perto/vencido e não lembrado hoje; texto editável | RN-22, RN-23, RN-30 | `folhaFila()` | Implementado |
| RF-23 | A IA reescreve o lembrete e sugere frases | Variar o texto | Texto curto, sem palavras de cobrança; personal aprova | RN-30, RI-02 | `ia/lembrete`, `ia/frases` · `api.test.js` | Implementado |
| RF-24 | O aluno responde a anamnese no convite, se o personal ativou | Conhecer o aluno | Validação completa; saúde só com consentimento | RN-34 | `lib/anamnese.js` · `anamnese.test.js` | Implementado |
| RF-25 | O personal vê alertas e respostas da anamnese e registra a retirada da autorização | Treino seguro e LGPD | Alertas em destaque; retirada apaga saúde | RN-34 | `blocoAnamnese()`, `alunos/:id/saude` · `dados-e-termos.test.js` | Implementado |
| RF-26 | O personal monta o modelo e envia propostas; o aluno aceita com CPF | Formalizar contratação | Cópia imutável; aceite único com IP; situação no painel | RN-35 | rotas `propostas`/`proposta` · `proposta.test.js` | Implementado |
| RF-27 | O personal é avisado do aniversário dos alunos no app e no celular | Relacionamento | Destaque no dia; push às 8h, 1 por dia | RN-36, RI-03 | `lib/avisos.js` · `aniversario.test.js` | Implementado |
| RF-28 | O aluno acompanha trilha, selos e sequência no link pessoal | Engajamento | Contagens de RN-19 a RN-22 | RN-19–22 | `aluno.js`, `GET /api/aluno/:token` · `logica.test.js` | Implementado |
| RF-29 | O aluno paga por Pix copia e cola e avisa "Já paguei" | Facilitar o pagamento | Código válido com valor; aviso vira `informado` | RN-24, RN-25 | `lib/pix.js` · `logica.test.js`, `api.test.js` | Implementado |
| RF-30 | O aluno gera e compartilha a imagem da conquista | Divulgação orgânica | PNG 1080×1920 com foto, selo e frase | RN-50 | `desenharArte()` em `aluno.js` | Implementado |
| RF-31 | O personal envia foto e gerencia frases | Personalizar a conquista | Foto ≤ ~450 KB; frases 3–110 caracteres, até 60 | RN-50 | rotas `foto`, `frases` · `api.test.js` | Implementado |

### Agenda (F14)

| ID | Descrição | Finalidade | Critério de aceitação | Depende de | Evidência | Situação |
|---|---|---|---|---|---|---|
| RF-32 | O personal configura a grade de atendimento ou escolhe "Não uso agenda" | Base para vagas | Validação de RN-31; grade guardada ao desligar | RN-31 | `conta/agenda`, `conta/agenda/uso` · `agenda.test.js` | Implementado |
| RF-33 | O personal consulta vagos, mapa da semana e envia os vagos por WhatsApp | Responder rápido | Vagos por dia; ocupantes; mensagem pronta | RN-32 | `montarAgenda()`, `textoHorariosLivres()` · `agenda.test.js` | Implementado |
| RF-34 | O personal associa e troca horários de alunos presenciais | Manter a agenda real | Lotação conferida nos horários novos; online não aparece | RN-32, RN-33 | `alunos/:id/horarios` · `agenda.test.js` | Implementado |
| RF-44 | O personal escolhe, em cada dia, **aulas em sequência** (períodos) ou **horários quebrados** (início de cada aula) | Atender em locais diferentes ou com início fora do passo da aula | Até 16 aulas por dia; nenhuma aula começa antes de a anterior terminar; trocar de modo mantém os horários quando cabem em até 4 períodos; erro mostrado no dia antes de salvar | RN-31 | `problemasDaAgenda()`, `periodosDosHorarios()`, `horariosDoDia()`; `folhaConfigAgenda()` · `agenda-ocupacao.test.js` | Implementado |
| RF-45 | O personal reserva horários da grade para si (**compromissos**: treino, outro local, indisponível) e libera quando quiser | Tirar dos vagos o que não está disponível | Só em horário sem aluno; nome livre até 20 caracteres; repetir na mesma hora em outros dias; fora dos vagos, do WhatsApp e do convite | RN-51 | `PUT /api/conta/agenda/compromissos`; `blocoReservar()`, `detalheDoCompromisso()` · `agenda-ocupacao.test.js` | Implementado |
| RF-46 | O personal vê a **ocupação da semana** (total, por dia, por período do dia, maiores janelas livres, vagas presas por pausa) e define os períodos do dia | Decidir onde abrir, fechar ou divulgar horários | Compromissos fora da conta; períodos de 2 a 6, o último até o fim do dia | RN-52 | `resumoOcupacao()`, `PUT /api/conta/agenda/faixas`; `cartaoOcupacao()`, `folhaFaixas()` · `agenda-ocupacao.test.js` | Implementado |
| RF-47 | O mapa mostra os **nomes** de quem treina (dupla, turma) e o personal **baixa a semana** como imagem, PDF (impressão) ou planilha | Ver e compartilhar a semana como na planilha que usava | Dupla "Lia / Darlan", turma "Lia +2", primeiro nome repetido com inicial; arquivos gerados no aparelho | RN-53 | `nomesCurtos()`, `textoDaCelula()`; `imagemDaSemana()`, `imprimirSemana()`, `baixarPlanilhaDaSemana()` · `agenda-ocupacao.test.js` | Implementado |

### Assinatura e administração (F20, F21)

| ID | Descrição | Finalidade | Critério de aceitação | Depende de | Evidência | Situação |
|---|---|---|---|---|---|---|
| RF-35 | O personal assina por Pix na tela, cartão parcelado ou cartão com renovação automática | Receita | Acesso estendido ao aprovar; dias restantes somados | RN-37, RN-39, RI-01 | `rotasAssinatura()` · `assinatura.test.js`, `renovacao.test.js` | Implementado |
| RF-36 | O personal cancela a renovação automática | Autonomia | Cancelamento imediato no Mercado Pago; acesso pago mantido | RN-39 | `assinatura/recorrente/cancelar` · `renovacao.test.js` | Implementado |
| RF-37 | O sistema retira o período de pagamento estornado | Proteção contra contestação | Uma vez por pagamento; parcial não altera | RN-40 | `retirarPagamento()` · `estorno.test.js` | Implementado |
| RF-38 | A administração acompanha indicadores e ajusta o acesso dos usuários | Operação | Resumo, usuários, pagamentos, configuração | — | `rotasAdmin()` · `assinatura.test.js` | Implementado |

### Privacidade e continuidade (F22–F24)

| ID | Descrição | Finalidade | Critério de aceitação | Depende de | Evidência | Situação |
|---|---|---|---|---|---|---|
| RF-39 | O personal exporta os dados em planilhas e JSON | Portabilidade (LGPD) | Sem segredos; funciona sem acesso; situações corretas | RN-43 | `lib/exportar.js` · `dados-e-termos.test.js`, `revisao.test.js` | Implementado |
| RF-40 | O personal apaga a própria conta | Direito de exclusão | Senha + confirmação; renovação cancelada antes | RN-42 | `conta/excluir` · `exclusao-e-backup.test.js` | Implementado |
| RF-41 | O sistema faz cópia semanal e a administração restaura quando preciso | Continuidade | 8 cópias; sem fotos; restauração preserva fotos | RN-45 | `lib/backup.js` · `exclusao-e-backup.test.js`, `revisao.test.js` | Implementado |
| RF-42 | O sistema guarda registros de acesso por 6 meses | Marco Civil | Eventos de RN-44; limpeza diária | RN-44 | `registrarAcesso()` · `revisao.test.js` | Implementado |
| RF-43 | O painel funciona como app instalável e recebe comprovantes compartilhados (Android) | Uso no celular | Manifest, service worker e `share_target`; botão de instalar sempre visível até instalar | RN-56 | `manifest.webmanifest`, `sw.js` | Implementado |
| RF-48 | O visitante conhece o produto na página inicial e chega ao cadastro ou ao plano escolhido em um toque | Converter visitas das redes em testes e assinaturas | Botões abrem o cadastro; plano escolhido chega selecionado; preços iguais aos do app | RN-55 | `public/index.html`, `GET /api/planos` · `vendas.test.js` | Implementado |
| RF-49 | O negócio mede visitas e conversões com Google Analytics e Meta Pixel | Saber quais vídeos trazem clientes | Google Analytics só para audiência, com opção de desligar na Política de privacidade; Meta Pixel só com aceite; nenhum código de terceiros no painel | RN-54 | `public/js/medicao.js` · `vendas.test.js` (política) | Google Analytics ligado; Meta Pixel desligado até ter o código [V] |
| RF-50 | A administração vê as visitas da página de vendas e o uso das telas do app sem sair do `/admin` | Decidir vídeos e melhorias com números | Aba Visitas com os dados do Google Analytics por período e o contador próprio; falha do Google vira mensagem e não derruba a aba | RN-57 | `lerAnalytics()`, `lerUso()` · `visitas.test.js` | Implementado; leitura do Google depende de `GA_CREDENCIAL` [V] |
| RF-51 | O personal esconde e mostra os valores em dinheiro do painel com um toque (olhinho) | Proteger os dados financeiros de quem está por perto | Todos os valores de consulta viram "R$ ••••"; os valores começam sempre escondidos, ao abrir o app e ao voltar para ele | RN-58 | `botaoOlhinho()`, `dinheiro()` em `painel.js` · conferência manual | Implementado |
| RF-52 | O personal informa o celular, se quiser, e autoriza ou não receber novidades e ofertas | Poder ajudar e divulgar com autorização | Cadastro conclui sem celular; caixa começa desmarcada; mudança na aba Conta; contas antigas recebem o pedido uma vez | RN-59 | `conta/criar`, `conta/contato` · `contato.test.js` | Implementado |
| RF-53 | A administração envia ao personal a mensagem do momento dele, por WhatsApp ou e-mail | Aumentar a ativação e as assinaturas | Lista de quem chamar; texto editável; mensagem livre, escrita na hora; e-mail quando não há celular; data do envio anotada; novidade só a quem autorizou | RN-59, RN-60 | `cartaoMensagem()`, `momentoDoContato()` · `contato.test.js` | Implementado |
| RF-54 | O personal em teste vê os primeiros passos e o que falta | Levar ao primeiro resultado sem depender de contato | Cartão no Início durante o teste; some ao terminar ou ao esconder | RN-61 | `cartaoPassos()`, `GET /api/painel` · `contato.test.js` | Implementado |

## 3.2 Requisitos não funcionais

| ID | Categoria | Descrição | Critério / evidência | Situação |
|---|---|---|---|---|
| RNF-01 | Custo | Operar no plano gratuito da Cloudflare (Workers, D1, KV, Workers AI) | Decisão de produto; `wrangler.jsonc` | Implementado |
| RNF-02 | Simplicidade | Sem etapa de build e sem dependências em produção (JavaScript puro, módulos ES) | `package.json` sem dependências | Implementado |
| RNF-03 | Usabilidade móvel | Interface de coluna única, botões grandes, janelas que fecham com gesto e com o "voltar" do celular | `estilo.css`, `janelaDeslizante()`, `sincronizarHistorico()` | Implementado |
| RNF-04 | Tom | Linguagem leve, sem "cara de cobrança" | RN-30 | Implementado |
| RNF-05 | Privacidade | Comprovante lido no aparelho; só hash no servidor; saúde só com consentimento | RN-47, RN-34 | Implementado |
| RNF-06 | Segurança de senha | PBKDF2-SHA256 com sal e 100 mil iterações; comparação em tempo constante | `hashSenha()`, `iguais()` | Implementado |
| RNF-07 | Segurança de sessão | Cookies HttpOnly + Secure; painel `SameSite=Lax`, admin `SameSite=Strict` e `Path=/api/admin` | `cookieSessao()`, `cookieAdmin()` | Implementado |
| RNF-08 | Integridade | Operações compostas em lote atômico (D1 `batch`) | ex.: exclusão de conta, baixa por comprovante | Implementado |
| RNF-09 | Evolução do banco | Mudanças só acrescentam tabelas/colunas; conversões versionadas, rodam uma vez, nada é apagado | `lib/banco.js` · `migracao.test.js` | Implementado |
| RNF-10 | Fuso horário | Datas de negócio no horário de Brasília (UTC−3 fixo) | `hojeBR()` | Implementado (ver risco em [14](14-diagnostico-recomendacoes.md)) |
| RNF-11 | Disponibilidade da publicação | Cada alteração na branch principal é publicada automaticamente | Workers Builds (Cloudflare) | Implementado |
| RNF-12 | Atualização imediata | O service worker não guarda cache: cada publicação aparece na hora | `public/sw.js` | Implementado |
| RNF-13 | Tamanho de requisição | Corpo até 800 KB; foto até 600 mil caracteres (base64) | `corpo()`, rota `foto` | Implementado |
| RNF-14 | Acessibilidade | Rótulos, `aria-pressed`, `role="alert"`, `aria-live` | telas em `public/js/` | Parcial (sem auditoria formal) |
| RNF-15 | Observabilidade | Erros vão para o log do Worker (Observability da Cloudflare) | `console.error` em `src/api.js` | Parcial (sem alertas) |
| RNF-16 | Tempo de resposta | Painel carrega todos os alunos de uma vez (até 500) | `GET /api/painel` | Implementado sem meta definida [V] |
| RNF-17 | Retorno de processamento | Toda gravação mostra que está processando (barra no topo e botão tocado girando, travado contra toque duplo) até a recarga terminar; erro novo fica à vista (a tela rola até ele, ou aparece um aviso no pé da tela) | `api()`, `avisoFlutuante()` em `comum.js`; `avisarErroNovo()` em `painel.js` | Implementado |

## 3.3 Requisitos de integração

| ID | Integração | Descrição | Evidência | Situação |
|---|---|---|---|---|
| RI-01 | Mercado Pago | Pagamentos (Pix e cartão), Checkout Pro, assinaturas recorrentes (preapproval), avisos assinados (x-signature), busca de pagamentos | `lib/mercadopago.js`, `rotasAssinatura()` | Implementado |
| RI-02 | Cloudflare Workers AI | Modelos Llama para frases e lembretes, com modelo alternativo em caso de falha | `pedirIA()` | Implementado |
| RI-03 | Web Push | VAPID (RFC 8292) e conteúdo cifrado (RFC 8291) para FCM, Apple, Mozilla e Windows | `lib/webpush.js` | Implementado |
| RI-04 | jsDelivr | pdf.js 6.2.108 e Tesseract.js 5.1.1 carregados no celular sob demanda | `public/comprovante/leitura.js` | Implementado |
| RI-05 | WhatsApp | Links `wa.me` com texto pronto (sem API) | várias telas | Implementado |
| RI-06 | Pix (padrão BR Code do Banco Central) | Código copia e cola estático com CRC16 | `lib/pix.js` | Implementado |
| RI-07 | Google Fonts | Fontes Inter e Space Grotesk | `public/*.html` | Implementado |
| RI-08 | Cloudflare D1, KV, Cron, Assets | Banco, cópias, agendamentos e arquivos estáticos | `wrangler.jsonc` | Implementado |
| RI-09 | Google Analytics Data API | Leitura dos relatórios da página de vendas | `lib/analytics.js` | Implementado; ligado pelo segredo `GA_CREDENCIAL` |

## 3.4 Requisitos implícitos, parciais e lacunas

| Tipo | Descrição | Evidência | Recomendação |
|---|---|---|---|
| Implícito | Um personal só enxerga e altera os próprios alunos (isolamento) | `alunoDoPersonal()`; filtros por `personal_id` · `comprovantes.test.js` (isolamento) | Manter em toda rota nova |
| Implícito | Link do aluno e da proposta funcionam como "senha" (token aleatório de 96 bits) | `aleatorio(12)` | Não expor tokens em logs/exportações (já excluídos) |
| Implícito | Limites de volume por personal (500 alunos, 60 frases, 2.000 propostas, 10 aparelhos) | `src/api.js` | Validar com o negócio [V] |
| Parcial | Acessibilidade sem auditoria | RNF-14 | Auditar com leitor de tela |
| Parcial | Sem limite de tentativas de login, recuperação e chave de administração | rotas `conta/entrar`, `conta/redefinir`, `admin/entrar` | Ver [13](13-seguranca-governanca.md) |
| Lacuna | Não há testes automatizados das telas (front-end) | `testes/` só cobre servidor e regras | Ver [12](12-testes-qualidade.md) |
| Lacuna | `LEIAME.md` citado em `public/comprovante/leitor-ui.js` não existe | — | Remover a menção ou apontar para este documento |
| Lacuna | Exclusão automática após 90 dias sem acesso | Termos citam o prazo; decisão registrada de não automatizar | Manter decisão documentada [V] |
