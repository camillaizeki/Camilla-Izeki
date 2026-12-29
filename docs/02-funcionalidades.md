# 2. Mapeamento de Funcionalidades

[← Visão de negócio](01-visao-negocio.md) · [Índice](README.md) · Próximo: [Requisitos →](03-requisitos.md)

Todas as funcionalidades abaixo estão **implementadas e em produção [C]**. Cada uma tem um identificador **Fxx**, citado nos requisitos ([03](03-requisitos.md)), nas regras ([04](04-regras-negocio.md)) e na matriz ([05](05-matriz-rastreabilidade.md)). Para o passo a passo do usuário, veja o [Manual do usuário](10-manual-usuario.md); para os contratos da API, [APIs e integrações](08-apis-integracoes.md).

| ID | Funcionalidade | Ator principal | Tela / rota |
|---|---|---|---|
| [F01](#f01) | Conta do personal (criar, entrar, sair, recuperar senha) | Personal | `/painel` |
| [F02](#f02) | Aceite dos Termos e da Política | Personal | `/painel` |
| [F03](#f03) | Primeiro acesso: modalidades e agenda | Personal | `/painel` |
| [F04](#f04) | Cadastro e edição de alunos pelo personal | Personal | Alunos › Novo aluno / Editar |
| [F05](#f05) | Autocadastro do aluno pelo convite | Aluno | `/c/<link>` |
| [F06](#f06) | Confirmação de cadastros | Personal | aba Novos |
| [F07](#f07) | Controle de mensalidades | Personal | Alunos, ficha do aluno |
| [F08](#f08) | Pausas | Personal | ficha do aluno |
| [F09](#f09) | Pacotes de aulas | Personal | Alunos, ficha do aluno |
| [F10](#f10) | Dashboard financeiro | Personal | aba Início |
| [F11](#f11) | Lista, filtros e busca de alunos | Personal | aba Alunos |
| [F12](#f12) | Lembretes por WhatsApp (com IA opcional) | Personal | fila de lembretes |
| [F13](#f13) | Leitura de comprovantes | Personal | Ler comprovante |
| [F14](#f14) | Agenda e horários vagos | Personal | aba Agenda |
| [F15](#f15) | Anamnese | Aluno / Personal | convite, ficha do aluno |
| [F16](#f16) | Propostas | Personal / Aluno | aba Novos, `/p/<código>` |
| [F17](#f17) | Aniversários (no app e no celular) | Personal | Início, Conta |
| [F18](#f18) | Página do aluno (trilha, Pix, conquista) | Aluno | `/a/<código>` |
| [F19](#f19) | Foto e frases da conquista (com IA opcional) | Personal | aba Conquista |
| [F20](#f20) | Assinatura do Renova.AI | Personal | planos, aba Conta |
| [F21](#f21) | Administração | Administração | `/admin` |
| [F22](#f22) | Exportação de dados e exclusão de conta | Personal | aba Conta |
| [F23](#f23) | Cópias de segurança | Sistema / Administração | agendador, `/admin` |
| [F24](#f24) | Registros de acesso | Sistema | — |
| [F25](#f25) | App na tela de início e compartilhamento | Personal | PWA |
| [F26](#f26) | Suporte | Personal | Conta, telas de erro |
| [F27](#f27) | Página de vendas | Visitante | `/` |
| [F28](#f28) | Primeiros passos e contato com o personal | Personal / Administração | aba Início, aba Conta, Admin › Usuários |

---

<a id="f01"></a>
## F01 · Conta do personal

- **Objetivo:** identificar o personal e proteger os dados dos alunos dele.
- **Atores:** personal; administração (código de recuperação).
- **Pré-condições:** nenhuma para criar; conta existente para entrar.
- **Entradas:** nome (2–60), e-mail, celular (opcional), senha (8–100), link de convite (slug), aceite dos termos, autorização para novidades (opcional, F28); para recuperar: e-mail, código e senha nova.
- **Fluxo principal (criar):** preenche o formulário → o link é sugerido a partir do primeiro nome → servidor valida e cria a conta com teste grátis, seis frases padrão e código de recuperação → abre sessão (cookie de 30 dias) → tela mostra o código uma única vez.
- **Fluxo principal (entrar):** e-mail + senha → sessão → painel.
- **Alternativos:** "Esqueci minha senha" com e-mail + código → senha nova, sessões antigas encerradas, novo código mostrado. Sem código: botões de suporte (F26) e geração pela administração (F21). Aba Conta gera um novo código a qualquer momento.
- **Exceções:** e-mail já cadastrado ao criar a conta → o painel abre a tela de entrar com o e-mail preenchido e o aviso "Você já tem conta com esse e-mail"; link já usado (o que foi digitado continua na tela, menos a senha); link inválido ou reservado; senha curta; e-mail/senha incorretos (mensagem única, sem revelar qual).
- **Regras:** RN-41, RN-46, RN-49, RN-44.
- **Saídas:** cookie `sessao` (HttpOnly, Secure, SameSite=Lax); código de recuperação.
- **Componentes:** `telaConta()`, `telaCodigo()` em `public/js/painel.js`; rotas `conta/criar`, `conta/entrar`, `conta/sair`, `conta/redefinir`, `conta/recuperacao` em `src/api.js`; `hashSenha()` (PBKDF2-SHA256, 100 mil iterações).

<a id="f02"></a>
## F02 · Aceite dos Termos e da Política

- **Objetivo:** registrar o consentimento do personal com a versão em vigor (LGPD).
- **Pré-condições:** sessão válida.
- **Fluxo:** ao criar a conta, a caixa de aceite é obrigatória; se `VERSAO_TERMOS` mudar, o painel mostra a tela de aceite antes de qualquer outra.
- **Regras:** RN-41.
- **Saídas:** `personais.termos_versao` e `termos_aceitos_em`.
- **Componentes:** `telaTermos()` em `painel.js`; rota `conta/termos`; páginas `public/termos.html` e `public/privacidade.html`.

<a id="f03"></a>
## F03 · Primeiro acesso: modalidades e agenda

- **Objetivo:** configurar o atendimento antes de usar o painel, para o convite já nascer certo.
- **Fluxo principal:** pergunta "Como você atende?" (presencial, online, os dois) → se atende presencial, abre a configuração da agenda com uma grade sugerida → "Salvar meus horários" ou "Não uso agenda".
- **Alternativo:** só online pula a agenda.
- **Exceções:** enquanto o personal presencial não decide, o convite não cadastra (RN-28).
- **Regras:** RN-28, RN-31, RN-33.
- **Componentes:** `desenhar()` (blocos de primeiro acesso), `cartaoModalidades()`, `folhaConfigAgenda()`, `usarAgenda()` em `painel.js`; rotas `conta/modalidades`, `conta/agenda`, `conta/agenda/uso`.

<a id="f04"></a>
## F04 · Cadastro e edição de alunos pelo personal

- **Objetivo:** registrar alunos que não usaram o convite e manter os dados atualizados.
- **Entradas:** nome, WhatsApp, modalidade (se atende os dois), aniversário (opcional), início dos treinos (opcional), forma de cobrança (mensalidade: valor + dia + primeira mensalidade; pacote: aulas + valor + "já pagou"), situação (ativo/inativo, na edição), meses de treino antes do controle (na edição, sem data de início).
- **Fluxo principal:** Alunos › Novo aluno → preenche → "Cadastrar aluno" → com agenda e aluno presencial, segue para escolher os horários (dá para "Definir depois").
- **Alternativos:** cadastro a partir de proposta aceita (dados pré-preenchidos, a proposta passa a apontar para o aluno); edição pela ficha; inativação; exclusão definitiva (apaga mensalidades, pausas, pacotes, aulas, comprovantes, pagadores e horários; a proposta permanece sem vínculo).
- **Exceções:** WhatsApp repetido ou inválido; valor < R$ 1,00; dia não escolhido; data de início futura; limite de 500 alunos.
- **Regras:** RN-13, RN-14, RN-15, RN-26, RN-48, RN-02.
- **Componentes:** `folhaFormulario()`, `camposCobranca()` em `painel.js`; rotas `POST /api/alunos`, `PUT/DELETE /api/alunos/:id`.

<a id="f05"></a>
## F05 · Autocadastro do aluno pelo convite

- **Objetivo:** o aluno se cadastra sozinho em cerca de um minuto, sem conta.
- **Atores:** aluno.
- **Pré-condições:** link válido; personal presencial já decidiu sobre a agenda.
- **Entradas:** nome, WhatsApp, aniversário (opcional), modalidade (se o personal atende os dois), "sou aluno novo" ou "já treino", desde quando treina e pausas (só quem já treina), dia preferido de pagamento (opcional), horários (presencial com agenda), anamnese (se ativa).
- **Fluxo principal:** etapa 0 (dados básicos; WhatsApp conferido no servidor) → horários → blocos da anamnese → "Começar minha jornada" → o aluno cai no link pessoal (`/a/<código>?novo=1`) com a tela de boas-vindas.
- **Alternativos:** sem anamnese e sem horário, o envio sai da própria etapa 0; vindo de proposta aceita, nome, WhatsApp, modalidade e dia já vêm preenchidos e a proposta é vinculada.
- **Exceções:** WhatsApp inválido ou já cadastrado (avisado na etapa 0); horário que acabou de ser ocupado (volta à escolha com a lista atualizada); agenda em configuração (423); limite de alunos; falha de conexão (tela "Não deu para abrir o convite" com "Tentar de novo").
- **Regras:** RN-26, RN-27, RN-28, RN-29, RN-32, RN-34.
- **Saídas:** aluno `novo`, horários reservados, anamnese (JSON).
- **Componentes:** `public/js/convite.js` (`continuar()`, `enviar()`, `telaAtual()`, `desenharHorarios()`, `desenharEtapa()`); rotas `GET/POST /api/convite/:slug`, `POST /api/convite/:slug/verificar`.

<a id="f06"></a>
## F06 · Confirmação de cadastros

- **Objetivo:** o personal decide a forma de cobrança e aceita ou recusa quem se cadastrou.
- **Fluxo:** aba Novos lista os `novo` com detalhes (desde quando treina, dia preferido, modalidade, aluno novo/já treina, horários, conflito de horário, resumo e alertas da anamnese, proposta aceita) → escolhe mensalidade ou pacote → "Confirmar aluno".
- **Alternativos:** ajustar horários antes; "Não é meu aluno" apaga o cadastro e libera a vaga.
- **Regras:** RN-15, RN-29, RN-48.
- **Componentes:** `abaNovos()` em `painel.js`; `PUT /api/alunos/:id` (com `status: 'ativo'`), `DELETE /api/alunos/:id`.

<a id="f07"></a>
## F07 · Controle de mensalidades

- **Objetivo:** saber, por aluno e mês, quanto é devido, quando vence e se foi pago.
- **Pré-condições:** aluno ativo, cobrança por mensalidade.
- **Fluxo principal:** a mensalidade do mês é criada sozinha → no cartão do aluno, "Marcar <mês> como pago" registra hoje e o valor previsto → aviso com "Desfazer" e "Avisar o aluno e enviar a conquista" (WhatsApp).
- **Alternativos (ficha do aluno):** "Outra data ou valor"; "Corrigir" um mês pago; "Desfazer pagamento" (adiantado: o mês deixa de existir); "Dispensar esta mensalidade"; "Voltar a cobrar este mês" (pausa, dispensada); mês anterior ao controle: "Informar se foi pago ou não"; "Lançar outro mês": de um mês, 1 a 12 meses, passado ou futuro, sem alterar os que já estavam pagos.
- **Exceções:** data futura; valor zero; mês fora do intervalo (antes de 2000 ou mais de 12 meses à frente).
- **Regras:** RN-01 a RN-13.
- **Componentes:** `lib/mensalidades.js`; `sincronizar()`, `estadoDoAluno()`, `comandoPagar()` em `src/api.js`; `cartaoAluno()`, `folhaAluno()`, `linhaMensalidade()`, `folhaPagar()`, `marcarPago()` em `painel.js`.

<a id="f08"></a>
## F08 · Pausas

- **Objetivo:** registrar períodos sem treino sem gerar cobrança indevida e sem contar como mês de treino.
- **Fluxo:** ficha › Registrar pausa (ou "Pausar" no cartão) → início, término opcional, "manter a mensalidade" → Registrar. Pausa em andamento: "Encerrar hoje"; qualquer pausa: "Apagar pausa".
- **Regras:** RN-04, RN-05, RN-18, RN-19.
- **Componentes:** `formularioPausa()`, `linhaPausa()` em `painel.js`; rota `alunos/:id/pausas`.

<a id="f09"></a>
## F09 · Pacotes de aulas

- **Objetivo:** cobrar por quantidade de aulas, com saldo e aviso de fim do pacote.
- **Fluxo:** "Registrar aula" (hoje) ou "Aula em outro dia" → saldo diminui; "Pacote pago" registra aulas, valor e data → saldo aumenta. Correção e exclusão de pacote e de aula.
- **Regras:** RN-16, RN-17.
- **Componentes:** `lib/pacotes.js`; rotas `alunos/:id/aulas`, `alunos/:id/pacotes`; `registrarAula()`, `folhaPacote()`, `folhaAula()` em `painel.js`.

<a id="f10"></a>
## F10 · Dashboard financeiro

- **Objetivo:** visão do mês: recebido, previsto, a vencer, em atraso e contagem de alunos.
- **Conteúdo:** cartão "Verificar hoje" (vencidos, vencem hoje, avisaram que pagaram; atalhos Conferir, Lembrar e Ler comprovante); navegação entre os últimos 12 meses e até 12 futuros; recebido do mês e composição (de meses anteriores, adiantado); comparação com o mês anterior; barra "x de y pagas"; recebido por modalidade; A vencer / Em atraso; Ativos / Pausados / Inadimplentes (cada número abre a lista filtrada correspondente); horários vagos; próximos aniversários; convites (notificações, instalar, plano).
- **Olhinho:** no topo do painel, no cartão do mês e no histórico do aluno; os valores em dinheiro das telas de consulta começam sempre escondidos; o toque mostra, até a pessoa sair do app.
- **Regras:** RN-07, RN-09, RN-16, RN-58.
- **Componentes:** `abaInicio()`, `cartaoPorModalidade()`, `cartaoVagos()` em `painel.js`; rota `GET /api/painel` (`resumo`, `financeiro`); `serieMensal()`, `mesesFuturos()`, `projecaoDoMes()`, `posicaoAtual()`.

<a id="f11"></a>
## F11 · Lista, filtros e busca de alunos

- **Objetivo:** encontrar rapidamente quem precisa de atenção.
- **Fluxo:** aba Alunos: resumo do mês, "Ler comprovante", "Lembrar (n)", "Novo aluno", busca por nome, filtro de modalidade (quando há as duas), filtros Todos / Pagos / Pendentes / Atrasados / Pausados (e "Ativos" quando vem do Início). Ordenação: atrasados, pendentes, pagos, em dia, pausados, inativos.
- **Componentes:** `abaAlunos()`, `alunosFiltrados()`, `noFiltro()`, `chipDoAluno()` em `painel.js`.

<a id="f12"></a>
## F12 · Lembretes por WhatsApp

- **Objetivo:** lembrar quem está perto do vencimento ou vencido, sem constranger.
- **Fluxo:** "Lembrar (n)" abre a fila → mensagem pronta e editável → "Reescrever com IA" (opcional) → "Enviar pelo WhatsApp" abre o `wa.me` com o texto e marca o aluno como lembrado hoje → próximo. "Pular", "Fechar". Também "Enviar lembrete" e "Enviar link da trilha" na ficha.
- **Exceções:** IA indisponível ou no limite diário (mensagem e texto padrão mantido).
- **Regras:** RN-22, RN-23, RN-30.
- **Componentes:** `abrirFila()`, `folhaFila()`, `textoLembrete()` em `painel.js`; rotas `POST /api/ia/lembrete`, `POST /api/alunos/:id/lembrado`; detalhes de IA em [09](09-inteligencia-artificial.md).

<a id="f13"></a>
## F13 · Leitura de comprovantes

- **Objetivo:** dar baixa a partir do print/PDF que o aluno mandou.
- **Entradas:** imagem (galeria ou câmera) ou PDF; vários de uma vez; no Android, compartilhado do WhatsApp.
- **Fluxo principal:** o arquivo é lido no celular (pdf.js ou OCR Tesseract) → extrai pagador, recebedor, valor, data e ID Pix → identifica o aluno → confere repetição → personal confirma aluno, valor, data e mês (padrão: mês em aberto mais antigo; ou o próximo, adiantado) → "Confirmar baixa".
- **Alternativos:** dois alunos com nome parecido (pergunta, sugere quem tem o valor igual); nenhum aluno (busca e opção "lembrar que X paga por Y"); lançamento manual; fila com resumo de vários comprovantes.
- **Exceções:** arquivo ilegível, PDF com senha, maior que 10 MB, sem internet para carregar o leitor; comprovante repetido (bloqueado com ID; alerta sem ID); recebedor diferente do personal (alerta); mês já pago (409).
- **Regras:** RN-47, RN-11.
- **Componentes:** `public/comprovante/leitura.js`, `extracao.js`, `leitor-ui.js`, `sw-compartilhamento.js`; `opcoesDoLeitor()` em `painel.js`; rotas `comprovantes`, `comprovantes/verificar`; `POST /comprovante` em `src/worker.js`.

<a id="f14"></a>
## F14 · Agenda e horários vagos

- **Objetivo:** saber na hora os horários livres e quem treina em cada horário, e decidir onde abrir ou fechar horários.
- **Fluxo:** aba Agenda: número de vagos, "Enviar horários vagos no WhatsApp", "Copiar mensagem", **cartão de ocupação** (total, por dia, por período do dia com "Ajustar períodos", maiores janelas livres, vagas presas por pausa), vagos dia a dia, conflitos, alunos fora da grade, alunos sem horário, mapa da semana com os nomes (dupla "Lia / Darlan", turma "Lia +2", compromissos pelo nome; toque mostra ocupantes, "Trocar", "Colocar um aluno neste horário" e, em horário vazio, "Reservar este horário para mim"; num compromisso, "Liberar este horário"), **Baixar minha semana** (imagem, imprimir ou salvar em PDF, planilha), ajustar grade (cada dia em **aulas em sequência** ou **horários quebrados**, com o erro mostrado no próprio dia e junto do Salvar, antes de ir ao servidor), ligar/desligar a agenda. Na aba Início, o cartão de vagos mostra "Semana x% ocupada".
- **Exceções:** grade inválida; aula avulsa que começa antes de a anterior terminar; encurtar a grade com alunos ou compromissos fora (lista e confirmação); horário cheio; reservar horário com aluno; colocar aluno em horário reservado; aluno inativo/online.
- **Regras:** RN-29, RN-31, RN-32, RN-33, RN-51, RN-52, RN-53.
- **Componentes:** `lib/agenda.js`, `public/js/agenda.js` (`resumoOcupacao()`, `textoDaCelula()`, `nomesCurtos()`); `abaAgenda()`, `mapaDaSemana()`, `detalheDoHorario()`, `blocoReservar()`, `detalheDoCompromisso()`, `cartaoOcupacao()`, `folhaFaixas()`, `imagemDaSemana()`, `imprimirSemana()`, `baixarPlanilhaDaSemana()`, `folhaHorarios()`, `folhaConfigAgenda()` em `painel.js`; rotas `conta/agenda`, `conta/agenda/uso`, `conta/agenda/compromissos`, `conta/agenda/faixas`, `alunos/:id/horarios`.

<a id="f15"></a>
## F15 · Anamnese

- **Objetivo:** conhecer objetivos, rotina, saúde e preferências do aluno antes da primeira aula.
- **Fluxo:** o aluno responde em etapas (objetivos, histórico e rotina, saúde, seu jeito, as aulas) com toques; a saúde pede autorização ou "Prefiro não responder". O personal vê resumo e alertas na aba Novos e, na ficha, todas as respostas. "Retirou a autorização" apaga a saúde.
- **Regras:** RN-34.
- **Componentes:** `lib/anamnese.js`; etapas em `convite.js`; `blocoAnamnese()` em `painel.js`; rotas `conta/anamnese`, `alunos/:id/saude`.

<a id="f16"></a>
## F16 · Propostas

- **Objetivo:** enviar valores e condições num link profissional e registrar o aceite.
- **Fluxo:** preenche o modelo uma vez (CREF, WhatsApp, formação, desde quando atua, valores por modalidade, incluso, formas de pagamento, números das condições, texto próprio opcional) → "Nova proposta": para quem, modalidade, plano em destaque, vencimento, observação → link `/p/<código>` enviado por WhatsApp → o aluno lê e aceita com nome e CPF (autoriza imagem opcionalmente) → "Fazer meu cadastro" leva ao convite pré-preenchido → no painel, situação enviada / vista / aceita / vencida.
- **Alternativos:** reenviar link, salvar em PDF (imprimir), apagar, enviar uma nova quando vence, retirar autorização de imagem, cadastrar como aluno pelo painel.
- **Regras:** RN-35.
- **Componentes:** `public/js/proposta-modelo.js`, `public/js/proposta.js`; `folhaModeloProposta()`, `folhaNovaProposta()`, `folhaProposta()`, `cartaoPropostas()` em `painel.js`; rotas `conta/proposta`, `propostas`, `proposta/:token`.

<a id="f17"></a>
## F17 · Aniversários

- **Objetivo:** lembrar o personal de dar parabéns no dia.
- **Fluxo:** cartão no topo do Início o dia todo, com "Mandar parabéns" (WhatsApp com texto pronto); depois vira uma faixa fina, também nas outras abas; lista dos próximos 7 dias; notificação no celular às 8h (ativada na aba Conta ou pelo convite do Início; teste de envio).
- **Regras:** RN-36.
- **Componentes:** `public/js/aniversario.js`, `campo-aniversario.js`, `notificacoes.js`; `lib/avisos.js`, `lib/webpush.js`; rotas `notificacoes`, `notificacoes/chave`, `notificacoes/teste`; `public/sw.js` (exibe a notificação).

<a id="f18"></a>
## F18 · Página do aluno

- **Objetivo:** engajar o aluno e facilitar o pagamento ao personal.
- **Fluxo:** boas-vindas (selo e meses) → trilha (meses feitos, próximo, bloqueados; sequência) → "Desbloquear <mês>" (ou "Renovar pacote") → Pix copia e cola → "Já paguei" → imagem da conquista (1080×1920, foto do personal, selo, frase sorteada) → "Compartilhar" (ou baixar).
- **Exceções:** cadastro aguardando confirmação; personal sem chave Pix ("terminando de configurar a renovação").
- **Regras:** RN-19 a RN-25, RN-50.
- **Componentes:** `public/js/aluno.js`; rotas `GET /api/aluno/:token`, `POST /api/aluno/:token/paguei`, `GET /api/foto/:slug`.

<a id="f19"></a>
## F19 · Foto e frases da conquista

- **Objetivo:** personalizar a imagem que o aluno compartilha.
- **Fluxo:** enviar/trocar foto (reduzida no celular para até 900 px, JPEG); marcar/desmarcar, apagar e adicionar frases; "Sugerir frases com IA" no tom escolhido → "Usar".
- **Regras:** RN-50, RN-30.
- **Componentes:** `abaArte()`, `reduzirFoto()` em `painel.js`; rotas `foto`, `frases`, `ia/frases`.

<a id="f20"></a>
## F20 · Assinatura do Renova.AI

- **Objetivo:** cobrar o personal pelo uso do app.
- **Fluxo:** aviso de teste no Início → "Ver planos" → escolhe plano e forma (Pix com desconto ou cartão) → **Pix:** QR Code e copia e cola na tela, conferência a cada 5 s por até 30 min, libera sozinho; **cartão com renovação automática:** formulário seguro do Mercado Pago no app, primeira cobrança em até 1 h; **cartão parcelado** (quando a renovação não está disponível ou já há uma ativa): checkout do Mercado Pago e volta ao painel. Aba Conta mostra o plano e permite cancelar a renovação (dois toques).
- **Exceções:** pagamento não configurado; conta suspensa; cortesia; renovação já ativa; cartão recusado; valor divergente; Pix vencido; estorno (RN-40).
- **Regras:** RN-37 a RN-40.
- **Componentes:** `lib/assinatura.js`, `lib/mercadopago.js`, `public/js/planos.js`; `rotasAssinatura()` em `src/api.js`.

<a id="f21"></a>
## F21 · Administração

- **Objetivo:** operar o negócio Renova.AI.
- **Abas:** **Resumo** (usuários por situação, receita, MRR, conversão, gráfico de 12 meses, pagamentos para olhar, estornos, vencendo em 7 dias, exclusões, aviso de cópia de segurança); **Usuários** (lista com filtro, incluindo "Para chamar" e "Aceitam novidades"; ficha com mensagem pronta para o personal (F28), somar dias, data final, cortesia, suspender, pagamento recebido por fora, código de recuperação, conferir/cancelar renovação); **Pagamentos** (filtro por situação, conferir no Mercado Pago); **Visitas** (Google Analytics da página de vendas por período de 1, 7, 28 ou 90 dias: visitantes, visitas, pessoas agora, origem, vídeo, ações, contas, assinaturas, cidade, aparelho e horário; e contador de uso das telas do painel e do aluno, RN-57); **Configuração** (preços, dias de teste, desconto no Pix, parcelas; cópias de segurança: lista, baixar, "Fazer uma cópia agora").
- **Pré-condições:** segredo `ADMIN_KEY` com 20+ caracteres; sessão de 12 h. Os números do Google exigem o segredo `GA_CREDENCIAL`; sem ele, a aba Visitas avisa e mostra só o contador.
- **Componentes:** `public/js/admin.js`; `lib/analytics.js`, `lib/uso.js`; `rotasAdmin()`, `resumoAdmin()`, `listarUsuarios()` em `src/api.js`.

<a id="f22"></a>
## F22 · Exportação de dados e exclusão de conta

- **Objetivo:** portabilidade e direito de exclusão (LGPD).
- **Fluxo:** aba Conta › Seus dados: planilha de alunos, planilha de pagamentos (CSV com `;` e vírgula decimal) e cópia completa (JSON). Apagar conta: motivo opcional, detalhe, senha e confirmação.
- **Regras:** RN-42, RN-43.
- **Componentes:** `cartaoExportar()`, `cartaoApagarConta()` em `painel.js`; `lib/exportar.js`; rotas `conta/exportar`, `conta/excluir`.

<a id="f23"></a>
## F23 · Cópias de segurança

- **Objetivo:** recuperar o sistema em caso de falha.
- **Fluxo:** agendador de domingo grava a cópia no KV; administração lista, baixa e força uma cópia; `scripts/restaurar-backup.mjs` converte em SQL.
- **Regras:** RN-45.
- **Componentes:** `lib/backup.js`, `src/worker.js` (`scheduled`), rotas `admin/backups`.

<a id="f24"></a>
## F24 · Registros de acesso

- **Objetivo:** cumprir o art. 15 do Marco Civil da Internet.
- **Regras:** RN-44.
- **Componentes:** `registrarAcesso()` em `src/api.js`; tabela `acessos`; limpeza em `lib/avisos.js`; exportação em `lib/exportar.js`.

<a id="f25"></a>
## F25 · App na tela de início e compartilhamento

- **Objetivo:** usar o painel como app no celular, sem lojas.
- **Fluxo:** cartão com o botão "Instalar o app" em todas as abas do painel, sempre que o app não está instalado naquele aparelho (RN-56). O botão abre o pedido do navegador ou, quando ele não existe (iPhone), o passo a passo; no navegador do Instagram e parecidos, no Android, vira "Abrir no Chrome para instalar"; depois de instalado no Android, o Renova.AI aparece no "Compartilhar" do WhatsApp para comprovantes.
- **Componentes:** `public/manifest.webmanifest`, `public/sw.js`, `public/js/instalar.js`, `public/comprovante/sw-compartilhamento.js`.

<a id="f26"></a>
## F26 · Suporte

- **Fluxo:** cartões e botões de WhatsApp e e-mail com a mensagem começada (motivo e conta), na aba Conta, na tela travada e em "Esqueci minha senha".
- **Componentes:** `public/js/suporte.js`.

<a id="f27"></a>
## F27 · Página de vendas

- **Objetivo:** transformar quem chega das redes sociais em teste grátis ou assinatura.
- **Atores:** visitante (personal ainda sem conta).
- **Conteúdo:** abertura com a tela real do app, situações do dia a dia, recursos, primeiros passos, instalação sem loja (vantagens, botão e um vídeo sem som para iPhone e outro para Android, que começam no Safari e no Chrome, com os passos escritos embaixo), depoimento de cliente real, teste grátis, planos, história verdadeira de como o app nasceu, segurança, perguntas frequentes e chamada final. Botão fixo no pé da tela, no celular. As telas são do app, com alunos fictícios; a do painel e a imagem que aparece ao compartilhar o link mostram os valores escondidos (olhinho fechado); a foto na imagem de conquista é de uma personal de verdade, sem o texto da blusa; usada com a autorização dela (23/12/2026). A seção da história usa a foto e os nomes das duas criadoras, enviados por elas. Depoimento só entra se for real, com texto, nome e foto autorizados por quem escreveu.
- **Link do Instagram:** `/insta` abre a página já com a origem da visita marcada como perfil do Instagram.
- **Fluxo (testar):** "Testar grátis" → `/painel?criar=1` → formulário de criar conta já aberto → primeiro acesso (F03). Quem já é cliente tem "Já usa o Renova.AI? Entrar" no topo do formulário.
- **Fluxo (assinar):** "Assinar o anual" → `/painel?criar=1&plano=anual` → cria a conta → guarda o código → tela de planos com o plano já escolhido, antes do primeiro acesso → Pix ou cartão (F20). "Agora não, quero testar grátis primeiro" segue sem pagar. Quem já está conectado vai direto aos planos.
- **Faixa no topo (só no celular):** enquanto o app não está instalado, diz como pôr o ícone na tela: no iPhone dentro do Instagram, dois passos numerados (tocar nos ••• no canto superior direito e "Abrir no navegador externo"); no Safari, três passos (••• e Compartilhar, Ver Mais, Adicionar à Tela de Início); no Android, botão de instalar ou de abrir no Chrome, já com o botão "Instalar o app agora" à vista. Dá para fechar, e ela volta sempre que a página é aberta de novo, até o app estar instalado. O iPhone não permite que um site abra o pedido de instalação.
- **Alternativos:** no navegador do Instagram, Facebook ou TikTok, a seção de instalação mostra "Abrir no Chrome para instalar" (Android) ou explica como abrir no Safari (iPhone); no celular, só o vídeo daquele aparelho fica aberto; quem pediu menos animação no aparelho vê o vídeo parado; no Android, o botão da própria página instala o app.
- **Exceções:** sem resposta de `GET /api/planos`, ficam os preços escritos no HTML; plano desconhecido no endereço é ignorado; conta com cortesia não vê a tela de planos.
- **Regras:** RN-54, RN-55, RN-37.
- **Componentes:** `public/index.html`, `public/vendas.css`, `public/js/vendas.js`, `public/js/medicao.js`, `public/medicao.html`; `telaPlanoPedido()` em `painel.js`; `escolherPlanoInicial()` em `planos.js`; rota `GET /api/planos`; `public/robots.txt`, `public/sitemap.xml`, `public/_headers`.

<a id="f28"></a>
## F28 · Primeiros passos e contato com o personal

- **Objetivo:** ajudar quem está testando a chegar ao primeiro resultado e permitir que a administração fale com cada personal na hora certa.
- **Atores:** personal; administração.
- **Celular e novidades:** o cadastro pede o celular, opcional, e oferece uma caixa desmarcada para receber novidades e ofertas. Quem já tinha conta vê o pedido uma vez no Início ("Salvar" ou "Agora não"). Os dois ficam na aba Conta, onde podem mudar.
- **Primeiros passos:** durante o teste, um cartão no Início mostra dois passos: cadastrar 5 alunos (com "Copiar convite", "Cadastrar aluno" e, quando há cadastro esperando, "Confirmar cadastros") e dar a primeira baixa. Some quando tudo é feito ou quando o personal toca em "Esconder".
- **Mensagem da administração:** em Usuários, o filtro "Para chamar" e o número no Resumo mostram quem espera uma mensagem. A ficha traz o texto pronto do momento (boas-vindas, oferecer ajuda, teste acabando, teste acabou), que pode ser trocado e editado. Todas começam com "Aqui é a Japa, do Renova.AI", para o contato ser de pessoa para pessoa. "Enviar pelo WhatsApp" aparece quando há celular; "Enviar por e-mail", sempre. O envio é feito pela pessoa, no aparelho dela; o app anota a data, e "Não enviei" desfaz.
- **Novidade ou oferta:** só aparece para quem autorizou. O filtro "Aceitam novidades" lista essas pessoas.
- **Mensagem livre:** traz só a saudação com o primeiro nome, e a administração escreve o resto. Aparece para todos; quem não autorizou novidades só deve receber ajuda e avisos da conta, como a ficha lembra. O envio fica anotado à parte e não tira a pessoa de "Para chamar".
- **Exceções:** celular inválido; mensagem vazia, ou livre só com a saudação, não é enviada; novidade com o texto entre colchetes ainda por preencher não é enviada; quem não autorizou é recusado também no servidor.
- **Regras:** RN-59, RN-60, RN-61.
- **Componentes:** `campoCelular()`, `marcaNovidades()`, `cartaoPedirCelular()`, `cartaoPassos()` em `public/js/painel.js`; `cartaoMensagem()` em `public/js/admin.js`; `textoMensagem()` em `public/js/mensagens.js`; `lib/contato.js`; rotas `conta/contato` e `admin/usuarios/:id` (ação `contato`).
