# 5. Matriz de Rastreabilidade

[← Regras de negócio](04-regras-negocio.md) · [Índice](README.md) · Próximo: [Arquitetura →](06-arquitetura-software.md)

Liga objetivos de negócio ([01](01-visao-negocio.md#13-objetivos)), funcionalidades ([02](02-funcionalidades.md)), requisitos ([03](03-requisitos.md)), regras ([04](04-regras-negocio.md)), componentes e testes ([12](12-testes-qualidade.md)). Caminhos relativos à raiz do repositório. "UI" = só verificado manualmente (não há teste automatizado de tela).

## 5.1 Matriz principal

| Objetivo | Funcionalidade | Requisito | Regra | Componente técnico | Teste associado | Situação |
|---|---|---|---|---|---|---|
| OB-09 | F01 Conta | RF-01, RF-02 | RN-41, RN-49 | `src/api.js` rotas `conta/criar`, `conta/entrar`, `conta/sair`; `hashSenha()`, `abrirSessao()`; `painel.js` `telaConta()` | `api.test.js` (fluxo completo), `dados-e-termos.test.js` (termos) | Implementado |
| OB-09 | F01 Recuperação | RF-03, RF-04 | RN-46 | `conta/redefinir`, `conta/recuperacao`, `admin/codigo`; `novoCodigo()`, `trocarCodigo()` | `api.test.js` | Implementado |
| OB-09 | F02 Termos | RF-05 | RN-41 | `conta/termos`; `VERSAO_TERMOS`; `painel.js` `telaTermos()`; `public/termos.html`, `privacidade.html` | `dados-e-termos.test.js` | Implementado |
| OB-03, OB-05 | F03 Primeiro acesso | RF-07, RF-32 | RN-28, RN-31, RN-33 | `conta/modalidades`, `conta/agenda`, `conta/agenda/uso`; `painel.js` `desenhar()`, `folhaConfigAgenda()` | `modalidade.test.js`, `agenda.test.js` | Implementado |
| OB-01 | F04 Cadastro pelo personal | RF-08, RF-09 | RN-13, RN-14, RN-15, RN-26, RN-48 | `POST/PUT/DELETE /api/alunos`; `lerCobranca()`, `semDuplicado()`, `normalizarWhats()`; `painel.js` `folhaFormulario()`, `camposCobranca()` | `api.test.js`, `pacotes.test.js`, `revisao.test.js` (vencimento 31) | Implementado |
| OB-03 | F05 Autocadastro | RF-10, RF-11 | RN-26, RN-27, RN-28, RN-29 | `GET/POST /api/convite/:slug`, `POST .../verificar`; `comandosHorarios()`; `convite.js` `continuar()`, `enviar()`, `telaAtual()` | `revisao.test.js`, `agenda.test.js`, `anamnese.test.js`, `pacotes.test.js`, `proposta.test.js` | Implementado |
| OB-03 | F06 Confirmação | RF-12 | RN-15, RN-29 | `PUT /api/alunos/:id` (status `ativo`); `painel.js` `abaNovos()` | `anamnese.test.js`, `agenda.test.js` | Implementado |
| OB-01 | F07 Mensalidades | RF-13, RF-14, RF-15, RF-16 | RN-01 a RN-13 | `lib/mensalidades.js` (`faltantes`, `ajustesDePausa`, `situacaoMensalidade`); `src/api.js` `sincronizar()`, `comandoPagar()`, rota `alunos/:id/mensalidades/:mes`; `painel.js` `folhaPagar()`, `marcarPago()` | `logica.test.js`, `comprovantes.test.js`, `revisao.test.js`, `migracao.test.js` | Implementado |
| OB-01 | F08 Pausas | RF-17 | RN-04, RN-05, RN-18 | rota `alunos/:id/pausas`; `pausaEm()`; `painel.js` `formularioPausa()`, `linhaPausa()` | `logica.test.js`, `revisao.test.js` | Implementado |
| OB-01 | F09 Pacotes | RF-18 | RN-16, RN-17 | `lib/pacotes.js`; rotas `alunos/:id/aulas`, `alunos/:id/pacotes`; `painel.js` `folhaPacote()` | `pacotes.test.js`, `comprovantes.test.js` | Implementado |
| OB-02 | F10 Dashboard | RF-19 | RN-07, RN-09, RN-16 | `GET /api/painel`; `resumoDoMes()`, `serieMensal()`, `mesesFuturos()`, `projecaoDoMes()`, `posicaoAtual()`; `painel.js` `abaInicio()` | `logica.test.js` (dashboard, adiantado), `modalidade.test.js` | Implementado |
| OB-02 | F10 Olhinho dos valores | RF-51 | RN-58 | `painel.js` `botaoOlhinho()`, `dinheiro()`; ícones em `comum.js` | conferência manual | Implementado |
| OB-02 | F11 Lista e filtros | RF-20 | RN-03, RN-22 | `filtroDoAluno()`; `painel.js` `abaAlunos()`, `noFiltro()`, `chipDoAluno()` | UI | Implementado |
| OB-01 | F13 Comprovantes | RF-21 | RN-47, RN-11 | `public/comprovante/*`; rotas `comprovantes`, `comprovantes/verificar`; `src/worker.js` (`/comprovante`); `painel.js` `opcoesDoLeitor()` | `comprovantes.test.js`, `comprovante-leitura.test.js` | Implementado |
| OB-04 | F12 Lembretes | RF-22, RF-23 | RN-22, RN-23, RN-30 | `painel.js` `folhaFila()`, `textoLembrete()`; rotas `ia/lembrete`, `alunos/:id/lembrado`; `pedirIA()` | `api.test.js` (IA), `logica.test.js` (fila por situação) | Implementado |
| OB-05 | F14 Agenda | RF-32, RF-33, RF-34, RF-44, RF-45, RF-46, RF-47 | RN-29, RN-31, RN-32, RN-33, RN-51, RN-52, RN-53 | `lib/agenda.js`, `public/js/agenda.js`; rotas `conta/agenda*` (incl. `compromissos`, `faixas`), `alunos/:id/horarios`; `painel.js` `abaAgenda()`, `folhaHorarios()`, `cartaoOcupacao()`, `blocoReservar()`, `folhaFaixas()`, `imagemDaSemana()` | `agenda.test.js`, `agenda-ocupacao.test.js`, `modalidade.test.js` | Implementado |
| OB-06 | F15 Anamnese | RF-24, RF-25 | RN-34 | `lib/anamnese.js`; rotas `conta/anamnese`, `alunos/:id/saude`; `convite.js` (etapas); `painel.js` `blocoAnamnese()` | `anamnese.test.js`, `dados-e-termos.test.js` | Implementado |
| OB-06 | F16 Propostas | RF-26 | RN-35 | `public/js/proposta-modelo.js`, `public/js/proposta.js`; rotas `conta/proposta`, `propostas`, `proposta/:token`; `painel.js` `folhaModeloProposta()`, `folhaNovaProposta()`, `folhaProposta()` | `proposta.test.js`, `dados-e-termos.test.js` (imagem) | Implementado |
| OB-07 | F17 Aniversários | RF-27 | RN-36 | `public/js/aniversario.js`, `notificacoes.js`; `lib/avisos.js`, `lib/webpush.js`; rotas `notificacoes*`; `public/sw.js` | `aniversario.test.js` | Implementado |
| OB-07 | F18 Página do aluno | RF-28, RF-29, RF-30 | RN-19 a RN-25, RN-50 | `public/js/aluno.js`; `GET /api/aluno/:token`, `POST .../paguei`; `lib/jornada.js` `calcular()`, `fases()`; `lib/pix.js` | `logica.test.js`, `api.test.js` | Implementado |
| OB-07 | F19 Conquista | RF-31, RF-23 | RN-50, RN-30 | rotas `foto`, `frases`, `ia/frases`; `painel.js` `abaArte()` | `api.test.js` | Implementado |
| OB-08 | F20 Assinatura | RF-06, RF-35, RF-36, RF-37 | RN-37, RN-38, RN-39, RN-40 | `lib/assinatura.js`, `lib/mercadopago.js`; `src/api.js` `rotasAssinatura()`, `liberarPagamento()`, `retirarPagamento()`, `registrarPagamentoMP()`, `registrarCobranca()`; `public/js/planos.js` | `assinatura.test.js`, `renovacao.test.js`, `estorno.test.js` | Implementado |
| OB-08 | F21 Administração | RF-38, RF-50 | RN-37, RN-40, RN-45, RN-57 | `rotasAdmin()`, `resumoAdmin()`, `listarUsuarios()`; `lib/analytics.js`, `lib/uso.js`; `public/js/admin.js` | `visitas.test.js`, `assinatura.test.js`, `exclusao-e-backup.test.js`, `estorno.test.js` | Implementado |
| OB-08 | F28 Primeiros passos e contato com o personal | RF-52, RF-53, RF-54 | RN-59, RN-60, RN-61 | `lib/contato.js`; rota `conta/contato`; `painel.js` `cartaoPassos()`, `cartaoPedirCelular()`; `admin.js` `cartaoMensagem()`; `public/js/mensagens.js` | `contato.test.js` | Implementado |
| OB-09 | F22 Exportação e exclusão | RF-39, RF-40 | RN-42, RN-43 | `lib/exportar.js`; rotas `conta/exportar`, `conta/excluir`; `painel.js` `cartaoExportar()`, `cartaoApagarConta()` | `dados-e-termos.test.js`, `exclusao-e-backup.test.js`, `revisao.test.js` | Implementado |
| OB-10 | F23 Cópias de segurança | RF-41 | RN-45 | `lib/backup.js`; `src/worker.js` `scheduled`; rotas `admin/backups*`; `scripts/restaurar-backup.mjs` | `exclusao-e-backup.test.js`, `revisao.test.js` | Implementado |
| OB-09 | F24 Registros de acesso | RF-42 | RN-44 | `registrarAcesso()`; tabela `acessos`; `lib/avisos.js` (limpeza) | `revisao.test.js` | Implementado |
| OB-01 | F25 PWA | RF-43 | RN-56 | `manifest.webmanifest`, `sw.js`, `instalar.js`, `comprovante/sw-compartilhamento.js`; `src/worker.js` (`POST /comprovante`) | UI (sem teste automatizado) | Implementado |
| OB-08 | F26 Suporte | — | — | `public/js/suporte.js` | UI | Implementado |
| OB-08 | F27 Página de vendas | RF-48, RF-49 | RN-54, RN-55 | `public/index.html`, `public/js/vendas.js`, `public/js/medicao.js`; `lib/video.js`; `GET /api/planos`; `painel.js` `telaPlanoPedido()` | `vendas.test.js` | Implementado |

## 5.2 Análise de impacto por componente

Use esta tabela para saber o que revisar (e retestar) quando um arquivo mudar.

| Componente | Requisitos afetados | Regras | Testes a rodar |
|---|---|---|---|
| `lib/jornada.js` | RF-13, RF-19, RF-28, RF-29 | RN-02, RN-19–RN-22 | `logica.test.js`, `revisao.test.js` |
| `lib/mensalidades.js` | RF-13 a RF-17, RF-19 | RN-01–RN-13 | `logica.test.js`, `revisao.test.js`, `modalidade.test.js` |
| `lib/pacotes.js` | RF-18, RF-19 | RN-16, RN-17 | `pacotes.test.js`, `comprovantes.test.js` |
| `lib/agenda.js` / `public/js/agenda.js` | RF-10, RF-32–RF-34, RF-44–RF-47 | RN-29, RN-31–RN-33, RN-51–RN-53 | `agenda.test.js`, `agenda-ocupacao.test.js`, `modalidade.test.js` |
| `lib/anamnese.js` | RF-24, RF-25 | RN-34 | `anamnese.test.js`, `dados-e-termos.test.js` |
| `lib/assinatura.js` / `lib/mercadopago.js` | RF-06, RF-35–RF-37 | RN-37–RN-40 | `assinatura.test.js`, `renovacao.test.js`, `estorno.test.js` |
| `lib/banco.js` | todos (estrutura) | RNF-09 | **todos**; atenção a `migracao.test.js` |
| `lib/backup.js` | RF-41 | RN-45 | `exclusao-e-backup.test.js`, `revisao.test.js` |
| `lib/exportar.js` | RF-39 | RN-43 | `dados-e-termos.test.js`, `revisao.test.js` |
| `lib/avisos.js` / `lib/webpush.js` | RF-27, RF-42 | RN-36, RN-44 | `aniversario.test.js`, `revisao.test.js` |
| `lib/pix.js` | RF-29 | RN-25 | `logica.test.js` |
| `lib/analytics.js` / `lib/uso.js` | RF-50 | RN-57 | `visitas.test.js` |
| `lib/contato.js` / `public/js/mensagens.js` | RF-52, RF-53, RF-54 | RN-59, RN-60, RN-61 | `contato.test.js` |
| `public/js/proposta-modelo.js` | RF-26 | RN-35 | `proposta.test.js` |
| `public/js/aniversario.js` | RF-27 | RN-36 | `aniversario.test.js` |
| `public/comprovante/extracao.js` | RF-21 | RN-47 | `comprovante-leitura.test.js`, `comprovantes.test.js` |
| `src/api.js` | todos os RF de servidor | todas | **todos** |
| `src/worker.js` | RF-27, RF-41, RF-43 | RN-36, RN-45 | `api.test.js`, `aniversario.test.js` |
| `public/js/painel.js`, `convite.js`, `aluno.js`, `planos.js`, `admin.js`, `proposta.js` | requisitos de interface | — | Sem teste automatizado: conferir manualmente com `node testes/servidor-local.js` (ver [11](11-instalacao-operacao.md)) |

## 5.3 Requisitos sem teste automatizado

| Requisito | Motivo | Como verificar hoje |
|---|---|---|
| RF-20 (filtros e números do Início) | Lógica só na interface | Abrir o painel local com dados de exemplo |
| RF-22 (fila de lembretes) | Interface | Painel local |
| RF-30 (imagem da conquista) | Canvas no navegador | Página do aluno local |
| RF-43 (instalação e compartilhamento) | Depende do aparelho | Android real com o app instalado |
| RNF-03, RNF-14 (usabilidade, acessibilidade) | Não automatizado | Revisão manual |
