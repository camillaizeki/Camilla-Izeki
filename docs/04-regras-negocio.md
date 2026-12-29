# 4. Regras de Negócio

[← Requisitos](03-requisitos.md) · [Índice](README.md) · Próximo: [Matriz de rastreabilidade →](05-matriz-rastreabilidade.md)

Catálogo das regras de negócio implementadas. Cada regra tem um identificador **RN-xx**, que é citado nos requisitos ([03](03-requisitos.md)), nas funcionalidades ([02](02-funcionalidades.md)) e na matriz ([05](05-matriz-rastreabilidade.md)). Todas estão **comprovadas no código [C]**, salvo indicação. A coluna "Teste" aponta o arquivo em `testes/` que cobre a regra (detalhes em [12](12-testes-qualidade.md)).

Convenções: valores em **centavos** no servidor; datas `AAAA-MM-DD` e meses `AAAA-MM` no **horário de Brasília** (`hojeBR()` em `lib/jornada.js`, UTC−3 fixo).

## 4.1 Mensalidades

| ID | Regra | Implementação | Teste |
|---|---|---|---|
| RN-01 | Cada aluno **ativo**, cobrado por **mensalidade**, com valor > 0 e mês de controle definido, ganha uma mensalidade por mês, do mês de controle (ou da retomada `gerar_desde`) até o mês atual. Gera no máximo 35 meses para trás. | `faltantes()` em `lib/mensalidades.js`; `sincronizar()` em `src/api.js` (roda ao abrir o painel, a ficha, a página do aluno e ao exportar) | `logica.test.js` |
| RN-02 | O vencimento é o dia escolhido no mês; quem escolhe 29, 30 ou 31 vence no **último dia** dos meses mais curtos. Vale para geração, edição do aluno e para dados antigos (versão 15 do banco). | `vencimentoNoMes()` em `lib/jornada.js`; rota `PUT /api/alunos/:id`; conversão 15 em `lib/banco.js` | `logica.test.js`, `revisao.test.js` |
| RN-03 | Situação da mensalidade: **pago** (`confirmado`), **em pausa** (`pausa`), **dispensada** (`dispensado`), **anterior** (`anterior`), **atrasado** (aberta com vencimento antes de hoje) ou **pendente** (aberta, vence hoje ou depois). `informado` (o aluno avisou) conta como aberta. | `situacaoMensalidade()` em `lib/mensalidades.js` | `logica.test.js` |
| RN-04 | Mensalidade que vence durante uma **pausa sem cobrança** nasce ou passa a `pausa`; se a pausa for removida ou "manter a mensalidade" for marcado, volta a `aberto`. | `faltantes()` e `ajustesDePausa()` | `logica.test.js` |
| RN-05 | "Voltar a cobrar este mês" num mês em pausa marca `cobrar_na_pausa = 1`: o mês fica em aberto mesmo com a pausa e não volta sozinho para `pausa`. | `ajustesDePausa()`; ação `reabrir` em `POST /api/alunos/:id/mensalidades/:mes` | `revisao.test.js` |
| RN-06 | Meses entre o **início dos treinos** e o início do controle aparecem no histórico como `anterior` (até 12 meses), sem valer como dívida nem como faturamento. O personal pode marcá-los como pagos ou "não foi pago" (vira `aberto`). | `faltantes()` (`MESES_ANTERIORES = 12`) | `logica.test.js` |
| RN-07 | **Faturamento pela data real do recebimento** (`recebido_em`), não pelo mês de referência. Um mês recebido em outro mês aparece como "de meses anteriores" ou "adiantado". | `resumoDoMes()`, `serieMensal()` | `logica.test.js` |
| RN-08 | Existe **um único registro** por aluno e mês. | `UNIQUE (aluno_id, mes)` na tabela `pagamentos` | `logica.test.js` |
| RN-09 | **Pagamento adiantado** pode ir até 12 meses à frente; entra no caixa do dia do recebimento, o mês futuro aparece como pago e a trilha só avança quando o mês chega. | `mesSeguinte()`, validação de mês em `src/api.js`; `calcular()` (só conta meses ≤ mês atual) | `logica.test.js` |
| RN-10 | "Lançar outro mês" com **vários meses** não altera mês que já estava pago (`seNaoPago`); a tela informa quais ficaram como estavam. "Corrigir" um mês pago continua permitido. | rota `POST /api/alunos/:id/mensalidades/:mes`; `folhaPagar()` em `painel.js` | `revisao.test.js` |
| RN-11 | Data de recebimento **não pode ser futura**; valor recebido > 0. | rota de mensalidades e de comprovantes | `comprovantes.test.js` |
| RN-12 | "Desfazer" de mês **futuro** apaga a linha (o mês volta a não existir). Reabrir ou dispensar **libera o comprovante** usado na baixa. | ação `reabrir`/`dispensar` | `comprovantes.test.js` |
| RN-13 | Ao editar valor ou dia de vencimento, só as mensalidades **em aberto ainda no prazo** acompanham; as vencidas, pagas e as que o aluno avisou ficam como estão. | rota `PUT /api/alunos/:id` | `revisao.test.js` |
| RN-14 | Aluno **inativo** não gera mensalidades e libera os horários. Ao **reativar**, as mensalidades recomeçam no mês atual (o período inativo não é cobrado). | `gerar_desde` em `PUT /api/alunos/:id`; `faltantes()` | `api.test.js` |
| RN-15 | Mudança de forma de cobrança: **mensal → pacote** dispensa a mensalidade em aberto do mês atual em diante; **pacote → mensal** recomeça as mensalidades no mês atual. | `PUT /api/alunos/:id` | `pacotes.test.js` |
| RN-48 | No cadastro feito pelo personal, mensalidade e dia de vencimento **começam em branco** (nunca há valor sugerido); a primeira mensalidade controlada é "neste mês" ou "no mês que vem"; a data de início dos treinos não pode ser futura. | `camposCobranca()` em `painel.js`; `POST /api/alunos` | `api.test.js` |

## 4.2 Pacotes de aulas

| ID | Regra | Implementação | Teste |
|---|---|---|---|
| RN-16 | **Saldo** = aulas dos pacotes pagos − aulas dadas. Saldo < 0: o aluno **deve** aulas (valor = aulas × preço da aula, preço = valor do pacote ÷ aulas). Saldo = 0: pacote acabou (pendente, valor do pacote "a vencer"). Saldo ≤ 2: entra na fila de lembretes. O pacote entra no faturamento do **dia do recebimento**. Mensalidade antiga em aberto pesa mais que o pacote no filtro. | `situacaoPacote()`, `pacotesComoRecebimentos()`, `precoAula()` em `lib/pacotes.js`; `alunoParaPainel()` | `pacotes.test.js` |
| RN-17 | Aula registrada **não pode ter data futura**. Registrar o pacote pago apaga o aviso "já paguei" do aluno. | rotas `aulas` e `pacotes` em `src/api.js`; `comandosPacote()` | `pacotes.test.js` |

## 4.3 Pausas

| ID | Regra | Implementação | Teste |
|---|---|---|---|
| RN-18 | Pausa tem início e fim opcional (sem fim = até o personal encerrar); fim ≥ início; **pausas não se sobrepõem**; em cada pausa o personal escolhe se a mensalidade continua valendo (`cobrar`). Aluno em pausa **mantém o horário** na agenda. | rota `pausas` em `src/api.js`; `estadoDe()` em `lib/agenda.js` | `logica.test.js`, `agenda.test.js` |

## 4.4 Jornada do aluno (trilha, selos e lembretes)

| ID | Regra | Implementação | Teste |
|---|---|---|---|
| RN-19 | **Meses de treino** = meses anteriores ao controle (pela data de início, descontando meses em pausa e a pausa declarada no autocadastro; ou o número informado pelo personal) + meses com mensalidade paga, do mês de controle até o mês atual, fora de pausa. Cada mês conta uma vez; pagamento de mês anterior ao controle é só financeiro. Aluno de pacote conta os meses em que teve aula. | `calcular()` em `lib/jornada.js`; `mesesComAula()` | `logica.test.js` |
| RN-20 | **Sequência**: meses pagos seguidos antes do mês-alvo; mês em pausa ou dispensado não conta nem quebra; mês pulado quebra (sem virar dívida). | `calcular()` | `logica.test.js` |
| RN-21 | **Selos**: 1 mês Bronze, 3 Prata, 6 Ouro, 12 Diamante; depois, a cada 12 meses, "N anos". | `MARCOS`, `marcoDe()`, `seloAtual()` | `logica.test.js` |
| RN-22 | **Situação da trilha**: `novo`, `inativo`, `informado` (aluno avisou), `pausado`, `em_dia` (vence em mais de 5 dias), `renova_em` (1 a 5 dias), `renova_hoje`, `aguardando` (vencido). O mês-alvo é a mensalidade em aberto mais antiga; sem nenhuma, o próximo mês não pago. | `calcular()` | `logica.test.js` |
| RN-23 | **Fila de lembretes**: alunos em `renova_hoje`, `renova_em` ou `aguardando` que ainda não foram lembrados hoje. | `precisaLembrar()` em `painel.js`; rota `POST /api/alunos/:id/lembrado` | — (só interface) |
| RN-24 | O **"Já paguei"** do aluno é só um aviso (`informado`); quem confirma é sempre o personal. Cadastro ainda não confirmado não pode avisar. | rota `POST /api/aluno/:token/paguei` | `api.test.js` |
| RN-25 | O **Pix copia e cola** do aluno é estático, com o valor da mensalidade-alvo (ou do pacote) e identificador `RENOVA<id>M<AAAAMM>` ou `RENOVA<id>P<n>`. Só aparece com chave Pix cadastrada, aluno confirmado e valor > 0. | `gerarPix()` em `lib/pix.js`; rota `GET /api/aluno/:token` | `logica.test.js` |
| RN-30 | Toda mensagem ao aluno é **leve**: fala da jornada, nunca de cobrança, dívida, atraso, débito ou vencimento. A IA só sugere; o personal aprova e envia pelo próprio WhatsApp. | `textoLembrete()` em `painel.js`; prompt da rota `ia/lembrete` | `api.test.js` |
| RN-50 | **Frases da conquista**: 3 a 110 caracteres, até 60 por personal; `{personal}` vira o nome do personal e `{meses}` os meses de treino; o aluno sorteia entre as ativas. Seis frases padrão na criação da conta. | rota `frases`; `FRASES_PADRAO` em `lib/banco.js`; `fraseAtual()` em `aluno.js` | `api.test.js` |

## 4.5 Cadastro de alunos e convite

| ID | Regra | Implementação | Teste |
|---|---|---|---|
| RN-26 | O **WhatsApp** é obrigatório, com DDD (10 ou 11 dígitos, com ou sem 55) e **único por personal**. No convite, formato e duplicidade são conferidos na primeira etapa. | `normalizarWhats()`, `semDuplicado()`; `POST /api/convite/:slug/verificar`; `whatsValido()` em `convite.js` | `revisao.test.js` |
| RN-27 | **Autocadastro** entra como `novo` (aguardando confirmação). O mês do cadastro conta quando for pago; meses de pausa declarados descontam da contagem e zeram a sequência; o dia de vencimento escolhido é só sugestão. O aceite do compartilhamento de dados é obrigatório. | `POST /api/convite/:slug` | `pacotes.test.js`, `api.test.js` |
| RN-28 | Enquanto um personal que atende presencialmente **não decidiu** se usa agenda, o convite mostra "terminando de configurar" e **não cadastra** (HTTP 423). Quem atende só online não espera. | `configurando` na rota `convite` | `modalidade.test.js` |
| RN-29 | Com agenda ativa, aluno presencial informa horário obrigatoriamente: **aluno novo** escolhe entre os livres (a vaga fica reservada até o personal confirmar ou recusar); **quem já treina** marca qualquer horário da grade, mesmo ocupado ou reservado pelo personal (gera "conflito" no painel). O aluno nunca vê quem ocupa os horários nem o nome dos compromissos. Agenda cheia: segue sem horário. | `comandosHorarios()`, `conferirVagas()` (`jaTreina`, `mostrarNomes:false`) | `agenda.test.js`, `agenda-ocupacao.test.js` |
| RN-49 | O **link de convite** (slug) tem 3 a 30 caracteres, letras minúsculas, números e hífen, sem começar/terminar com hífen, e não pode ser palavra reservada (`api`, `painel`, `admin` etc.). | `RESERVADOS` e rota `conta/criar` | `api.test.js` |

## 4.6 Agenda e modalidades

| ID | Regra | Implementação | Teste |
|---|---|---|---|
| RN-31 | **Grade de atendimento**: duração da aula em 30, 40, 45, 50, 60, 75 ou 90 min; 1 a 20 alunos por horário; até 4 períodos por dia, sem sobreposição, cada um com pelo menos uma aula; e até 16 **horários avulsos** por dia, com início livre (ex.: 7h30 num dia de hora em hora). Num dia com avulsos, nenhuma aula começa antes de a anterior terminar, e nenhuma termina depois da meia-noite. **Nenhum horário fora da grade** vale; encurtar a grade exige confirmação e remove os horários de alunos e os compromissos que ficaram fora. | `validarAgenda()`, `foraDaGrade()`, `compromissosFora()` em `lib/agenda.js`; `horariosDoDia()` em `public/js/agenda.js`; `PUT /api/conta/agenda` | `agenda.test.js`, `agenda-ocupacao.test.js` |
| RN-32 | **Horários do aluno**: até 14 (pelo personal) ou 7 (no convite); a lotação só é conferida nos horários novos (reduzir vagas não trava a edição). Inativo e online não têm horário; aluno em pausa e cadastro novo ocupam vaga. | `validarHorarios()`, `conferirVagas()`, `montarAgenda()` | `agenda.test.js` |
| RN-33 | **Modalidade**: o personal atende presencial, online ou os dois; cada aluno é presencial ou online. Online não entra na agenda e não informa horário; passar para online libera os horários. Personal só online não usa agenda. Cobrança, pausas, pacotes, anamnese e jornada valem igual. | `modalidadesDo()`, `agendaAtiva()` em `src/api.js` | `modalidade.test.js` |
| RN-51 | **Compromissos do personal**: horário da grade reservado com um nome livre (1 a 20 caracteres, até 120 na semana). Só entra em horário **sem aluno**; não tem vaga (não conta nos vagos, no WhatsApp, no convite nem na ocupação); o personal não coloca aluno nele (precisa liberar antes). Os compromissos ficam guardados junto da grade e sobrevivem a mudanças dela, exceto os que ficam fora. | `validarCompromissos()`, `montarAgenda()` (`compromisso`, `vagas: 0`), `conferirVagas()`; `PUT /api/conta/agenda/compromissos` | `agenda-ocupacao.test.js` |
| RN-52 | **Ocupação da semana** = vagas ocupadas ÷ vagas (alunos em pausa e cadastros novos ocupam; compromissos ficam fora), arredondada, no total, por dia e por **período do dia**. Os períodos são definidos pelo personal (2 a 6, cada um vai do fim do anterior até a hora escolhida, o último até o fim do dia; padrão: manhã até 12h, almoço até 14h, tarde até 18h, noite). **Janelas livres**: 2 ou mais horários vazios seguidos (um começa quando o outro termina); mostra as 3 maiores. Reflete a agenda atual, sem histórico. | `resumoOcupacao()`, `FAIXAS_PADRAO` em `public/js/agenda.js`; `validarFaixas()`; `PUT /api/conta/agenda/faixas` | `agenda-ocupacao.test.js` |
| RN-53 | **Nomes na grade**: a célula mostra o primeiro nome; quem divide o primeiro nome com outro aluno da agenda ganha a inicial do último sobrenome; dupla "A / B"; três ou mais "A +2"; compromisso pelo nome. No mapa do celular, aluno sozinho com vaga sobrando aparece só pelo nome (a cor "Com vaga" indica a sobra); na imagem e na planilha, "Nome · 1 vaga". A imagem, o PDF e a planilha da semana são gerados no aparelho do personal e não passam pelo servidor. | `nomesCurtos()`, `textoDaCelula()`; `imagemDaSemana()`, `baixarPlanilhaDaSemana()` em `painel.js` | `agenda-ocupacao.test.js` |

## 4.7 Anamnese

| ID | Regra | Implementação | Teste |
|---|---|---|---|
| RN-34 | O personal escolhe se o convite pede a anamnese. Quando pedida, toda pergunta visível precisa de resposta e os detalhes obrigatórios de texto; opções "Nenhuma"/"Está ótimo assim"/"Nada, sou constante" são exclusivas; algumas perguntas aceitam no máximo 2. A parte de **saúde só é guardada com consentimento** (data registrada); o aluno pode pular. Retirar a autorização apaga as respostas de saúde e registra a data. Alertas de saúde: sinais no esforço, cautela médica, lesão, condições, remédio contínuo. | `ANAMNESE`, `validarAnamnese()`, `retirarSaude()`, `lerAnamnese()` em `lib/anamnese.js` | `anamnese.test.js`, `dados-e-termos.test.js` |

## 4.8 Propostas

| ID | Regra | Implementação | Teste |
|---|---|---|---|
| RN-35 | Para enviar proposta, o modelo precisa de CREF, WhatsApp e ao menos um valor da modalidade. Validade de 1 a 30 dias. A proposta guarda **cópia imutável** do conteúdo. Aceite exige nome completo (2+ palavras), **CPF válido** e marcação de leitura; registra data, hora, IP e navegador; só um aceite; proposta vencida não aceita. A primeira abertura pelo aluno marca "vista" (o personal conferindo não conta). No online, a **desistência em 7 dias** (CDC art. 49) entra sempre e não é editável. O personal pode editar o texto das condições por modalidade. | `validarModelo()`, `faltaNoModelo()`, `montarProposta()`, `cpfValido()`, `DESISTENCIA` em `public/js/proposta-modelo.js`; rotas `propostas` e `proposta` | `proposta.test.js` |

## 4.9 Aniversários

| ID | Regra | Implementação | Teste |
|---|---|---|---|
| RN-36 | Guarda só **dia e mês**. 29/02 comemora em 28/02 nos anos não bissextos. Aluno inativo fica de fora. No dia, destaque no Início; às 8h, **uma** notificação por personal com todos os nomes; personal sem acesso (teste/plano vencido, suspenso) não recebe. Não há aviso por e-mail. | `lib/avisos.js`, `public/js/aniversario.js` | `aniversario.test.js` |

## 4.10 Assinatura do personal

| ID | Regra | Implementação | Teste |
|---|---|---|---|
| RN-37 | Teste grátis de 7 dias (configurável de 0 a 90). Planos mensal, trimestral, semestral e anual (preços configuráveis; padrão R$ 24,90, 67,90, 119,90 e 199,00). Pix com desconto (padrão 5%). Cartão sem renovação parcela até o número de meses do plano (limitado à configuração). Ao pagar, **os dias que restavam continuam valendo** (31/01 + 1 mês = último dia de fevereiro). Valor pago menor que o cobrado ou moeda diferente vira `divergente` e **não libera**. Cada pagamento libera **uma vez**. | `lib/assinatura.js`; `liberarPagamento()`, `registrarPagamentoMP()` | `assinatura.test.js` |
| RN-38 | Sem acesso, o painel **trava** (HTTP 402) e mostra os planos; alunos e links continuam funcionando. Rotas livres: assinatura, termos, exportação, exclusão de conta, código de recuperação e notificações. | `personalLogado({ livre })` | `assinatura.test.js` |
| RN-39 | **Renovação automática**: só uma ativa por vez; cartão recusado marca `recusada`; se o painel estava travado e a recorrência ficou ativa, ganha 1 dia enquanto a primeira cobrança é processada; o cancelamento é imediato e mantém o período já pago. | rota `assinatura/recorrente` | `renovacao.test.js` |
| RN-40 | **Estorno total ou contestação** de um pagamento que liberou acesso retira o período que ele somou (uma vez só; `aplicado = 2`). Se o acesso ficar no passado, o painel trava. Devolução parcial não muda nada. | `retirarPagamento()` | `estorno.test.js` |

## 4.11 Conta, privacidade e continuidade

| ID | Regra | Implementação | Teste |
|---|---|---|---|
| RN-41 | Aceite dos Termos e da Política obrigatório ao criar a conta; quando a versão (`VERSAO_TERMOS`) muda, o personal aceita de novo antes de usar o painel. | `src/api.js` | `dados-e-termos.test.js` |
| RN-42 | **Exclusão de conta** exige senha e confirmação; cancela antes a renovação automática (se o Mercado Pago falhar, nada é apagado); apaga personal, alunos e tudo ligado. Ficam: pagamentos da assinatura (fiscal), registro da exclusão (primeiro nome, e-mail mascarado, números, motivo) e registros de acesso até 6 meses. A exclusão é irreversível. | rota `conta/excluir` | `exclusao-e-backup.test.js`, `revisao.test.js` |
| RN-43 | **Exportação** (planilhas CSV e cópia completa JSON) funciona mesmo sem acesso e nunca inclui senha, sessão, código de recuperação ou token dos links. | `lib/exportar.js` | `dados-e-termos.test.js` |
| RN-44 | **Registros de acesso** (IP, data, hora, navegador) ao criar conta, entrar, trocar senha, abrir o painel (no máximo 1 por hora por IP) e apagar a conta; guardados 6 meses, mesmo após a exclusão. | `registrarAcesso()`; limpeza em `avisosDoDia()` | `revisao.test.js` |
| RN-45 | **Cópia de segurança** todo domingo às 3h (Brasília), 8 mais recentes, sem sessões e sem fotos; a restauração mantém as fotos do banco. Exclusão de conta não é revertida por cópia. | `lib/backup.js` | `exclusao-e-backup.test.js`, `revisao.test.js` |
| RN-46 | **Recuperação de senha** por código de 12 caracteres (formato XXXX-XXXX-XXXX), mostrado uma vez; ao usar, gera outro e encerra as sessões abertas. A administração pode gerar um novo código. | `novoCodigo()`, rotas `conta/redefinir`, `conta/recuperacao`, `admin/codigo` | `api.test.js` |
| RN-54 | **Medição**: o Google Analytics carrega na página de vendas sem aviso prévio, só para medir audiência (legítimo interesse), sem sinais nem personalização de anúncios; mede visita, rolagem, cliques de saída e as ações da página. Na Política de privacidade, seção 12, a pessoa desliga: o envio para e os cookies são apagados. Quem já havia recusado continua fora. No painel, as conversões (conta criada, assinatura paga) saem por uma página vazia, sem dados de alunos, só de quem foi medido na página de vendas. O Meta Pixel, desligado, só pode carregar com aceite, por servir a publicidade. | `botaoDeMedicao()`, `carregar()`, `registrarConversao()` em `public/js/medicao.js` | `vendas.test.js` |
| RN-55 | **Preços da página de vendas** são os da configuração do app: o HTML traz os valores padrão e a página busca os atuais ao abrir. | `GET /api/planos`; `atualizarPrecos()` em `public/js/vendas.js` | `vendas.test.js` |
| RN-56 | **Convite para instalar** aparece em todas as abas até o app estar instalado no aparelho, sem opção de adiar. No Android e no computador, abrir pelo ícone ou instalar grava uma marca que esconde o convite; se o navegador voltar a oferecer a instalação, a marca sai. No iPhone, o convite some só dentro do app aberto pelo ícone, porque o Safari não informa se o ícone existe. Na página de vendas, a faixa do topo segue a mesma marca, mas pode ser fechada; volta sempre que a página é aberta de novo. | `instalado()`, `avisoInstalar()` em `public/js/instalar.js`; `mostrarFaixa()` em `public/js/vendas.js` | roteiro manual |
| RN-57 | **Contador de uso**: cada abertura de aba do painel e de página do aluno (trilha, Pix, imagem, convite, proposta) soma 1 no total daquela tela no dia. Não guarda quem abriu, IP, aparelho nem código de aluno; não usa cookies e não vai a terceiros. O painel só conta com a sessão aberta. | `contarUso()` em `lib/uso.js`; `contarTela()` em `public/js/uso.js` | `visitas.test.js` |
| RN-58 | **Olhinho dos valores**: esconde os valores em dinheiro nas telas de consulta (Início, Alunos, histórico do aluno e propostas). **Começa sempre fechado** ao abrir o app e fecha de novo quando a pessoa sai dele (outro app, outra aba ou tela bloqueada); os valores só aparecem quando o personal toca no olhinho, e a escolha não é guardada. Continuam à vista os valores que a pessoa precisa conferir ao agir: dar baixa, ler comprovante, editar cadastro, montar proposta, enviar mensagem e os preços da assinatura. É proteção visual: não muda o que o servidor envia nem substitui a senha. | `botaoOlhinho()`, `dinheiro()` em `public/js/painel.js` | conferência manual |
| RN-59 | **Celular e novidades**: o celular do personal é opcional e serve para ajuda e avisos da conta. Novidades e ofertas exigem autorização própria, separada dos termos, que começa desmarcada; o app guarda quando foi dada e quando foi retirada. O pedido a quem já tinha conta aparece uma vez só. | `lerCelular()` e rota `conta/contato` em `src/api.js`; `aceitaNovidades()` em `lib/contato.js` | `contato.test.js` |
| RN-60 | **Momento do contato**: em teste há menos de 1 dia → boas-vindas; depois disso, sem 5 alunos ativos ou sem nenhuma baixa → oferecer ajuda; faltando até 2 dias → teste acabando; até 30 dias depois do fim do teste → teste acabou. Assinante, cortesia, suspenso e quem já cumpriu os passos não entram. A mensagem anotada como enviada sai da lista; a mensagem livre é anotada à parte e não tira ninguém dela. O app nunca envia sozinho. | `momentoDoContato()` em `lib/contato.js` | `contato.test.js` |
| RN-61 | **Primeiros passos**: valem só durante o teste; contam alunos ativos (meta de 5, `META_ALUNOS`) e a primeira mensalidade paga ou pacote pago. A escolha de esconder fica no aparelho. | `cartaoPassos()`; `passos` em `GET /api/painel` | `contato.test.js` |

## 4.12 Comprovantes

| ID | Regra | Implementação | Teste |
|---|---|---|---|
| RN-47 | A imagem/PDF **nunca vai ao servidor**; guarda-se só o **hash** do ID da transação Pix (bloqueia repetição, único por personal) ou, sem ID, o hash de pagador+valor+data (só alerta). Não dá baixa em mês já pago nem em cadastro não confirmado. O personal pode pedir para lembrar que "Maria paga pelo Lucas". | `public/comprovante/`; rota `comprovantes` | `comprovantes.test.js`, `comprovante-leitura.test.js` |

## 4.13 Regras que precisam de validação com o negócio [V]

| Tema | Situação atual no código | Pergunta |
|---|---|---|
| Retenção de dados após o fim do acesso | Termos falam em "pelo menos 90 dias"; não há exclusão automática (decisão registrada de não implementar) | Manter só como texto? |
| Limites (500 alunos, 60 frases, 2.000 propostas) | Fixos no código | São limites comerciais ou só de proteção? |
| Reembolso parcial | Não altera o acesso | Deveria reduzir proporcionalmente? |
