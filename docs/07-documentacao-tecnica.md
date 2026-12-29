# 7. Documentação Técnica do Código

[← Arquitetura](06-arquitetura-software.md) · [Índice](README.md) · Próximo: [APIs e integrações →](08-apis-integracoes.md)

Descrição do propósito e do comportamento de cada módulo relevante, com as funções principais, as regras ([04](04-regras-negocio.md)) e os requisitos ([03](03-requisitos.md)) que atende e os pontos de atenção. Os contratos HTTP estão em [08](08-apis-integracoes.md).

## 7.1 `lib/banco.js` — estrutura do banco

**Responsabilidade:** criar e evoluir o banco D1 sem perder dados (RNF-09).

| Função / constante | Comportamento |
|---|---|
| `TABELAS`, `TABELAS_NOVAS` | `CREATE TABLE/INDEX IF NOT EXISTS`, executados sempre no primeiro acesso de cada instância |
| `COLUNAS_NOVAS` | `ALTER TABLE ADD COLUMN`; erro "coluna já existe" é ignorado |
| `CONVERSOES` | Conversões de dados numeradas (2 a 17); cada uma roda em lote com a gravação de `meta.versao` |
| `prepararBanco(db)` | Executa o que falta e marca `pronto` (memória da instância) |
| `esquecerBanco()` | Só para testes |
| `FRASES_PADRAO` | Seis frases criadas para cada conta nova |

**Esquema atual (versão 17):**

| Tabela | Colunas | Observações |
|---|---|---|
| `personais` | id, slug, nome, email, senha_hash, senha_sal, pix_tipo, pix_chave, pix_nome, pix_cidade, valor_padrao, dia_padrao, tom, foto, criado_em, recuperacao_hash, plano, acesso_ate, cortesia, bloqueado, anamnese_ativa, agenda, usa_agenda, modalidades, proposta, termos_versao, termos_aceitos_em, celular, celular_pedido_em, novidades_em, novidades_retirada_em, contatos (JSON: tipo e data) | `valor_padrao`/`dia_padrao` não são mais usados (gravados `NULL`); `agenda` e `proposta` são JSON; `usa_agenda` NULL = ainda não decidiu |
| `sessoes` | token, personal_id, expira_em | expira em 30 dias (segundos Unix) |
| `alunos` | id, personal_id, token, nome, whatsapp, mes_inicio, meses_pausa, base_meses, seq_base, mes_cadastro, status, valor, dia_venc, lembrado_em, criado_em, data_inicio, mes_controle, gerar_desde, modo, pacote_aulas, pacote_informado_em, anamnese, ja_treina, modalidade, nascimento | `status`: novo, ativo, inativo; `modo`: mensal, pacote; `nascimento` "MM-DD"; `anamnese` JSON |
| `pagamentos` | id, aluno_id, mes, status, informado_em, confirmado_em, valor_previsto, vencimento, recebido_em, valor_recebido, cobrar_na_pausa | `UNIQUE(aluno_id, mes)`; `status`: aberto, informado, confirmado, pausa, dispensado, anterior |
| `pausas` | id, aluno_id, inicio, fim, cobrar | `fim` NULL = sem término |
| `pacotes` | id, aluno_id, aulas, valor, recebido_em, criado_em | |
| `aulas` | id, aluno_id, data, criado_em | |
| `horarios` | aluno_id, dia, hora | PK (aluno, dia, hora); dia 0 = domingo |
| `frases` | id, personal_id, texto, ativa, origem | origem: padrao, propria, ia |
| `comprovantes` | id, personal_id, aluno_id, hash, tipo, mes, pacote_id, valor, recebido_em, criado_em | índice único (personal_id, hash) quando `tipo='e2e'` |
| `pagadores` | personal_id, nome_normalizado, nome, aluno_id, criado_em | "Maria paga pelo Lucas" |
| `propostas` | id, personal_id, token, aluno_id, nome, whatsapp, modalidade, conteudo, criado_em, valida_ate, vista_em, aceita_em, aceite_nome, aceite_cpf, aceite_imagem, aceite_ip, aceite_agente, imagem_retirada_em | `conteudo` = cópia JSON do que o aluno viu |
| `push_inscricoes` | id, personal_id, endpoint, p256dh, auth, aparelho, criado_em | `endpoint` único |
| `avisos_enviados` | personal_id, data, canal | evita aviso repetido no dia |
| `assinatura_pagamentos` | id, personal_id, plano, metodo, valor, status, valor_pago, parcelas, mp_preferencia, mp_pagamento, aplicado, observacao, criado_em, atualizado_em, aprovado_em, recorrente_id | `metodo`: pix, cartao, recorrente, manual; `aplicado`: 0, 1, 2 (estornado) |
| `assinaturas_recorrentes` | id, personal_id, plano, valor, mp_preapproval, status, proxima_cobranca, criado_em, atualizado_em, cancelado_em | status: criada, ativa, pausada, cancelada, recusada |
| `admin_sessoes` | token, expira_em | 12 h |
| `contas_excluidas` | id, personal_id, nome, email, plano, situacao, alunos, criada_em, motivo, detalhe, excluida_em | e-mail mascarado |
| `acessos` | id, personal_id, evento, ip, agente, em | 6 meses |
| `uso` | dia, tela, total | contador de aberturas por dia (RN-57); sem dado pessoal |
| `meta` | chave, valor | `versao`, `config_assinatura`, chaves VAPID, `backups`, `ultimo_backup` |

**Pontos de atenção:** não há chaves estrangeiras; ao criar tabela ligada a aluno ou personal, inclua-a na exclusão do aluno (`DELETE /api/alunos/:id`) e na exclusão da conta (`conta/excluir`). Toda mudança de estrutura deve ser aditiva, com nova entrada em `CONVERSOES` e ajuste do teste de versão em `testes/migracao.test.js`.

## 7.2 `lib/jornada.js` — trilha do aluno

**Relação com o negócio:** meses de treino, selos, sequência e próximo mês (RN-02, RN-19 a RN-22; RF-28).

| Função | Entrada → Saída |
|---|---|
| `hojeBR(agora?)` | timestamp → `{ ano, mes, dia }` em UTC−3 |
| `chaveMes`, `somaMes`, `diferencaMeses`, `nomeMes`, `dataISO` | utilitários de meses `AAAA-MM` |
| `vencimentoNoMes(mes, dia)` | `'2026-02', 31` → `'2026-02-28'` |
| `marcoDe(meses)`, `seloAtual(meses)` | nome do selo e quanto falta para o próximo |
| `mesesBase(mesInicio, mesCadastro, mesControle, pausa)` | meses de treino antes do controle |
| `calcular(aluno, pagamentos, hoje, pausas)` | `{ meses, sequencia, alvo, nomeAlvo, vencimento, dias, situacao, emPausa, selo }` |
| `fases(meses, situacao, nomeAlvo)` | itens da trilha (feitas, próxima, bloqueadas) |
| `pausaEm(pausas, data)` | pausa que cobre a data |

**Atenção:** o fuso é fixo em UTC−3 (o Brasil não tem horário de verão desde 2019). Pagamentos futuros não contam como meses de treino.

## 7.3 `lib/mensalidades.js` — controle mensal

**Relação com o negócio:** RN-01 a RN-07, RN-09; RF-13, RF-19.

| Função | Comportamento |
|---|---|
| `faltantes(aluno, pagamentos, pausas, hoje)` | mensalidades que faltam criar (inclui meses `anterior`) |
| `ajustesDePausa(pagamentos, pausas)` | troca `aberto` ↔ `pausa` conforme as pausas; respeita `cobrar_na_pausa` |
| `situacaoMensalidade(m, hoje)` | pago, pausado, dispensado, anterior, atrasado, pendente |
| `filtroDoAluno(...)` | filtro da lista (novo, inativo, atrasado, pendente, pausado, pago, em_dia) |
| `resumoDoMes`, `posicaoAtual` | totais do mês e posição geral (a vencer / em atraso) |
| `serieMensal(pagamentos, hoje, qtd, futuros)` | indicadores mês a mês (recebido, previsto, pagas, de outros meses, adiantado) |
| `mesesFuturos`, `projecaoDoMes` | meses futuros na série e previsto deles a partir do cadastro |
| `rotuloMes`, `vencimentoDe` | "dezembro de 2026"; alias de `vencimentoNoMes` |

## 7.4 `lib/pacotes.js` — pacote de aulas

RN-16, RN-17; RF-18. Funções: `saldoDe`, `precoAula`, `situacaoPacote` (filtro, situação, a vencer, em atraso), `pacotesComoRecebimentos` (para o dashboard), `mesesComAula` (para a trilha).

## 7.5 `lib/agenda.js` e `public/js/agenda.js` — agenda

RN-29, RN-31 a RN-33, RN-51 a RN-53; RF-32 a RF-34, RF-44 a RF-47. `public/js/agenda.js` tem as regras usadas no navegador e no servidor (`DIAS`, `DURACOES`, `horariosDoDia` (períodos + horários avulsos), `horariosDaGrade`, `rotuloHora`, `resumoHorarios`, `textoHorariosLivres`, `nomesCurtos`, `textoDaCelula`, `resumoOcupacao`, `FAIXAS_PADRAO`, `faixasDa`). [C]

**JSON da grade** (`personais.agenda`): `{ duracao, vagas, dias: { "1": [["06:00","12:00"]] }, avulsos?: { "2": ["07:30"] }, compromissos?: [{ dia, hora, nome }], faixas?: [{ nome, ate }] }`. `avulsos`, `compromissos` e `faixas` são opcionais e ficam fora do JSON quando vazios; grades antigas continuam válidas, sem conversão de banco. A rota da grade preserva `compromissos` e `faixas` já salvos. [C] `lib/agenda.js` valida e calcula:

| Função | Comportamento |
|---|---|
| `validarAgenda(d)` | lança `Error` com a primeira mensagem de `problemasDaAgenda()` (em `public/js/agenda.js`, usada também no celular para mostrar cada erro no seu dia); devolve `{ duracao, vagas, dias, avulsos? }` |
| `periodosDosHorarios(horas, duracao)` (`public/js/agenda.js`) | horários quebrados → períodos em sequência (trechos de aulas emendadas); `null` se passar de 4 ou chegar à meia-noite |
| `validarCompromissos(config, lista)` | nome 1–20 caracteres, só horários da grade, sem repetidos, até 120 |
| `validarFaixas(lista)` | 2 a 6 períodos em ordem; o último vai até `24:00` |
| `compromissosFora(config, compromissos)` | compromissos que ficam fora de uma grade nova |
| `lerAgenda(texto)` | JSON → objeto (ou `null`) |
| `validarHorarios(lista, max)` | sem repetidos, ordenados, no máximo `max` |
| `montarAgenda(config, alunos)` | horários com ocupantes, livres, excedentes, fora da grade, conflitos, sem horário; horário com compromisso traz `compromisso` (nome) e `vagas: 0` |
| `foraDaGrade(config, alunos)` | quem perde horário com a grade nova |
| `livresDaAgenda` | só horários com vaga, sem nomes (convite) |
| `conferirVagas(config, outros, atuais, pedidos, opções)` | lança `Error` com `codigo` (`fora`, `ocupado`); horário reservado recusa, exceto para quem já treina (`jaTreina`) |
| `resumoOcupacao(agenda, config)` (`public/js/agenda.js`) | `{ vagas, ocupadas, pct, porDia, porFaixa, janelas, pausa }` a partir do mapa montado |

## 7.6 `lib/anamnese.js`

RN-34; RF-24, RF-25. `ANAMNESE` (roteiro em 5 etapas, servido ao convite), `validarAnamnese()` (valida tudo; saúde só com consentimento; data registrada), `retirarSaude()`, `lerAnamnese()` (alertas e resumo para o personal), `itensDaAnamnese()` (todas as respostas).

## 7.7 `lib/assinatura.js`

RN-37, RN-38; RF-06, RF-35. Cálculo puro, sem banco.

| Função / constante | Comportamento |
|---|---|
| `CONFIG_PADRAO`, `lerConfig`, `validarConfig` | preços em centavos, dias de teste, desconto Pix, parcelas |
| `valorCobrado(config, plano, metodo)` | aplica o desconto do Pix |
| `tabelaPlanos(config)` | tabela para a tela (por mês, economia, parcelas) |
| `somarMeses(iso, meses)` | soma (ou subtrai) meses de calendário respeitando fim de mês |
| `estenderAcesso(acessoAte, plano)` | a partir do fim atual (se no futuro) ou de agora |
| `situacaoDoAcesso`, `temAcesso`, `assinaturaPublica` | teste, ativa, cortesia, teste_encerrado, vencida, bloqueada |
| `statusDoMP(status)` | approved → aprovado; refunded/charged_back → reembolsado; etc. |

## 7.8 `lib/mercadopago.js`

RI-01. `chamarMP()` (fetch com Bearer, idempotência, erros como `ErroMP`), `montarPreferencia()` (Checkout Pro), `montarPix()` (pagamento Pix de 30 min), `dadosDoPix()`, `montarRecorrente()` (preapproval com token de cartão), `statusRecorrenteDoMP()`, `linkDoCheckout()` (sandbox com token `TEST-`), `avisoAutentico()` (HMAC SHA-256 do `x-signature`). **Atenção:** sem timeout explícito nem retentativa automática (ver [08](08-apis-integracoes.md#83-integrações-externas)).

## 7.9 `lib/pix.js`

RN-25; RF-29. `gerarPix({ chave, nome, cidade, centavos, txid })` monta o BR Code estático (campos EMV, CRC16-CCITT). `normalizarChave()` formata celular (+55), CPF/CNPJ, e-mail e chave aleatória. **Atenção:** a chave não é validada contra o banco; chave digitada errada gera Pix que o banco recusa.

### `lib/analytics.js` e `lib/uso.js`

RF-50, RN-57, RI-09. `lerAnalytics(env, dias)` assina um JWT RS256 com a conta de serviço (`GA_CREDENCIAL`), troca por um token de leitura e pede dois lotes de cinco relatórios (`batchRunReports`) e o tempo real. Relatórios ficam 5 minutos na memória; erros viram mensagem (`ErroGA`). `contarUso()` soma uma abertura e `lerUso()` devolve os totais do período.

### `lib/contato.js` e `public/js/mensagens.js`

RF-52 a RF-54, RN-59 a RN-61. `momentoDoContato(p, { alunos, baixas }, agora)` diz qual mensagem combina com o personal, ou `null`; `aceitaNovidades(p)` confere a autorização; `lerContatos()` lê as mensagens já anotadas. Os textos ficam no navegador, em `textoMensagem()`, e a administração pode editá-los antes de enviar. O tipo `livre` traz só a saudação.

## 7.10 `lib/webpush.js` e `lib/avisos.js`

RN-36, RN-44; RF-27, RF-42, RI-03. `webpush.js` implementa VAPID (JWT ES256) e cifra `aes128gcm` com WebCrypto, aceita só endpoints de serviços conhecidos (`enderecoValido`) e guarda as chaves VAPID em `meta` (ou usa `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`). `avisos.js`: `notificarPersonal()` (envia a todos os aparelhos e apaga inscrições 404/410) e `avisosDoDia()` (aniversariantes, um aviso por personal e dia, limpeza de `avisos_enviados` com mais de 60 dias e de `acessos` com mais de 6 meses).

## 7.11 `lib/backup.js`

RN-45; RF-41. `fazerBackup(env)` lê todas as tabelas (menos sessões; `personais` sem `foto`), grava `backup-AAAA-MM-DD` no KV, mantém 8 e registra o resultado em `meta`; `listarBackups`, `lerBackup`, `ultimoBackup`; `backupParaSQL(copia)` gera SQL (`DELETE` + `INSERT`; em `personais`, `INSERT ... ON CONFLICT DO UPDATE` sem tocar a foto).

## 7.12 `lib/exportar.js`

RN-43; RF-39. `dadosCompletos()` (JSON com personal, alunos sem token, mensalidades, pausas, pacotes, aulas, horários, propostas sem token, frases, pagadores, assinatura, registros de acesso), `csvAlunos()`, `csvPagamentos()` (`;`, vírgula decimal, BOM para o Excel; situação "Em pausa (não cobrado)" e "Antes do controle pelo app").

## 7.13 `src/worker.js`

Entrada do Worker. `fetch`: `/api/*` → `atenderApi()`; `POST /comprovante` sem service worker → redireciona para `/painel?comprovante=reenviar`; `/insta` → página de vendas com a origem do Instagram; `/video/x` → `entregarVideo()` (`lib/video.js`), que devolve o vídeo da página de vendas inteiro ou o trecho pedido; `/c/x`, `/a/x`, `/p/x` → página correspondente (`lib/pagina.js`); o resto → `env.ASSETS`. `scheduled`: o cron diário roda `avisosDoDia()`; o de domingo, `fazerBackup()`.

## 7.14 `src/api.js` — API

**Responsabilidade:** autenticação, validação, orquestração das regras e acesso ao banco para todas as rotas. Funções de apoio relevantes:

| Função | Propósito |
|---|---|
| `Falha`, `json()`, `corpo()` | erro de domínio; resposta JSON sem cache; leitura do corpo (até 800 KB) |
| `texto()`, `inteiro()`, `dataValida()`, `normalizarWhats()`, `lerNascimento()` | validação de entradas |
| `hashSenha()`, `iguais()`, `novoCodigo()`, `trocarCodigo()` | senha, comparação em tempo constante, código de recuperação |
| `registrarAcesso()` | registros de acesso (RN-44) |
| `abrirSessao()`, `personalLogado()`, `personalDaSessao()` | sessão do personal; trava 402 |
| `personalPublico()` | dados do personal para o painel (sem segredos) |
| `sincronizar()`, `estadoDoAluno()` | cria mensalidades faltantes e ajusta pausas |
| `alunoParaPainel()`, `mensalidadeParaPainel()`, `pagoAte()`, `mesSeguinte()` | formato de saída do painel |
| `lerCobranca()`, `comandosPacote()`, `comandoPagar()` | forma de cobrança, pacote pago, baixa (upsert) |
| `horariosPorAluno()`, `ocupantes()`, `comandosHorarios()` | agenda |
| `lerChave()`, `comprovanteUsado()` | comprovantes |
| `situacaoProposta()`, `propostaParaPainel()` | propostas |
| `pedirIA()` | Workers AI com modelo alternativo e mensagens de limite |
| `liberarPagamento()`, `retirarPagamento()`, `registrarPagamentoMP()`, `conferirNoMP()` | assinatura avulsa |
| `recorrenteAtual()`, `registrarCobranca()`, `atualizarRecorrente()`, `conferirRecorrente()`, `cancelarRecorrente()` | renovação automática |
| `adminLogado()`, `listarUsuarios()`, `resumoAdmin()` | administração |
| `rotear()`, `rotasAssinatura()`, `rotasAdmin()`, `atenderApi()` | roteamento e tratamento de erros |

**Pontos de atenção:** arquivo grande (cerca de 2.300 linhas) com roteamento por `if`; a ordem das condições importa (ex.: `admin` e `assinatura` são desviados antes das rotas que exigem login). Toda rota nova de personal deve chamar `personalLogado()` (com `{ livre: true }` só quando precisar funcionar sem plano) e filtrar por `personal_id`.

## 7.15 `public/js/comum.js`

Base das telas: `api()` (fetch JSON com erro tipado; nas gravações liga o sinal de processando: classe `processando` no `body` e `carregando` no botão tocado, desligada 250 ms depois da última chamada, para cobrir a recarga), `avisoFlutuante()` (aviso no pé da tela), `el()` (cria elementos com segurança contra injeção de HTML), `icone()`, `reais()`, `paraCentavos()` ("1.250,00" → 125000), `campo()`, `copiar()`, `montar()`, `formatarWhats()`/`mascararWhats()` (formato "(DD) 9XXXXXXXX").

## 7.16 `public/js/painel.js` — painel do personal

**Responsabilidade:** toda a interface do personal (abas Início, Alunos, Agenda, Novos, Conquista, Conta e as janelas por cima). Estado em variáveis do módulo (`dados`, `aba`, `folha`, `filtro`…). `desenhar()` monta a tela inteira; `agir()`/`agirNaFolha()` executam uma ação, recarregam (`GET /api/painel`) e redesenham, levando a tela até o erro (`mostrarErro()`); ao fim de cada desenho, `avisarErroNovo()` rola até um erro novo ou, se ele não estiver na tela, mostra `avisoFlutuante()`. As janelas (`folha`) entram no histórico do navegador para o "voltar" fechá-las e fecham com gesto de arrastar (`janelaDeslizante()`).

Funções por área: conta (`telaConta`, `telaCodigo`, `telaTermos`, `telaTravada`); aniversário (`cartaoAniversario`, `faixaAniversario`, `cartaoAvisos`); Início (`abaInicio`); alunos (`abaAlunos`, `cartaoAluno`, `chipDoAluno`, `noFiltro`, `folhaAluno`, `folhaPagar`, `folhaPacote`, `folhaAula`, `folhaFormulario`, `camposCobranca`); lembretes (`abrirFila`, `folhaFila`, `textoLembrete`); comprovantes (`opcoesDoLeitor`, `abrirLeitor`); propostas (`folhaModeloProposta`, `folhaNovaProposta`, `folhaProposta`, `cartaoPropostas`); agenda (`abaAgenda`, `mapaDaSemana`, `detalheDoHorario`, `blocoReservar`, `detalheDoCompromisso`, `cartaoOcupacao`, `folhaFaixas`, `imagemDaSemana`, `compartilharImagemDaSemana`, `imprimirSemana`, `baixarPlanilhaDaSemana`, `folhaHorarios`, `folhaConfigAgenda`, `salvarAgenda`); Novos (`abaNovos`); Conquista (`abaArte`); Conta (`abaConta`, `cartaoExportar`, `cartaoApagarConta`).

**Pontos de atenção:** arquivo com cerca de 3.000 linhas e estado global; redesenhar a tela recria os campos, então formulários usam `avisoNoFormulario()` para mostrar erros sem perder o que foi digitado. Não redesenha enquanto o formulário de cartão do Mercado Pago está aberto (`ocupado()`).

## 7.17 Outras telas e módulos do navegador

| Arquivo | Responsabilidade |
|---|---|
| `public/js/convite.js` | autocadastro em etapas; `continuar()` confere o WhatsApp no servidor; `telaAtual()` redesenha a etapa certa (inclusive a 0) |
| `public/js/aluno.js` | trilha, Pix, "Já paguei", imagem da conquista em canvas |
| `public/js/proposta.js` | página pública da proposta, aceite, impressão em PDF |
| `public/js/proposta-modelo.js` | regras da proposta (compartilhadas com o servidor): modelo, condições, CPF |
| `public/js/planos.js` | planos, Pix na tela (expira em 30 min), cartão com renovação (Bricks), cancelamento |
| `public/js/admin.js` | administração em cinco abas |
| `public/js/mensagens.js` | textos das mensagens da administração aos personais |
| `public/js/aniversario.js`, `campo-aniversario.js` | regras e campo de aniversário |
| `public/js/notificacoes.js` | ativar, desativar, testar Web Push |
| `public/js/instalar.js` | instalação do PWA no painel e na página de vendas: `instalado()`, `instalarAgora()`, `linkChrome()` |
| `public/js/suporte.js` | contatos de suporte |
| `public/js/vendas.js` | página de vendas: preços atuais, ordem das instruções por aparelho, faixa de instalar, vídeos que tocam ao aparecer, botão fixo, cliques |
| `public/js/medicao.js` | códigos do Google Analytics e do Meta Pixel, botão de desligar (`botaoDeMedicao()`) e eventos (`medir()`, `registrarConversao()`) |
| `public/js/uso.js` | avisa o servidor que uma tela foi aberta: `contarTela()` |
| `public/comprovante/leitura.js` | PDF (pdf.js) e OCR (Tesseract), arquivo só na memória, até 10 MB |
| `public/comprovante/extracao.js` | extração dos dados e identificação do aluno (puro; usado também pelo servidor em `normalizarNome`) |
| `public/comprovante/leitor-ui.js` | tela do leitor (fila, confirmação, avisos) |
| `public/comprovante/sw-compartilhamento.js` | recebe o compartilhamento do Android no service worker |
| `public/sw.js` | instalação, notificações e clique na notificação; sem cache |

## 7.18 Como implementar uma funcionalidade nova com segurança

1. Descreva a regra em [04](04-regras-negocio.md) com um novo `RN-xx` e o requisito em [03](03-requisitos.md).
2. Coloque o cálculo puro em `lib/` (ou em `public/js/` se o navegador também precisar) e escreva o teste em `testes/`.
3. Mudança de banco: só acrescente (tabela/coluna em `banco.js`) e crie a próxima versão em `CONVERSOES`; atualize `testes/migracao.test.js`.
4. Rota nova em `src/api.js`: `personalLogado()`, validação com `texto`/`inteiro`/`dataValida`, filtro por `personal_id`, lote atômico para gravações múltiplas.
5. Inclua os dados novos na exclusão do aluno e da conta, na exportação (`lib/exportar.js`) e confira se devem entrar na cópia de segurança.
6. Interface: use `el()` (nunca `innerHTML` com dados do usuário) e `avisoNoFormulario()` para erros.
7. Rode `npm test` e confira a tela com `node testes/servidor-local.js`.
8. Atualize esta documentação (ver [README](README.md#manutenção-desta-documentação)).
