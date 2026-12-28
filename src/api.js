// API do Renova.AI: atende tudo que começa com /api/.
import { prepararBanco, FRASES_PADRAO } from '../lib/banco.js';
import { gerarPix, normalizarChave } from '../lib/pix.js';
import { situacaoPacote, pacotesComoRecebimentos, mesesComAula, precoAula } from '../lib/pacotes.js';
import { calcular, fases, hojeBR, chaveMes, somaMes, mesesBase, marcoDe, dataISO } from '../lib/jornada.js';
import {
  lerConfig, validarConfig, valorCobrado, tabelaPlanos, inicioDoTeste, estenderAcesso, situacaoDoAcesso, temAcesso, somarMeses,
  assinaturaPublica, statusDoMP, mesBR, PLANOS, METODOS, MESES_DO_PLANO, parcelasDoPlano,
} from '../lib/assinatura.js';
import { TIPOS_CONTATO, META_ALUNOS, aceitaNovidades, lerContatos, momentoDoContato } from '../lib/contato.js';
import {
  chamarMP, mpConfigurado, montarPreferencia, montarPix, dadosDoPix, montarRecorrente, statusRecorrenteDoMP, linkDoCheckout, avisoAutentico, ErroMP,
} from '../lib/mercadopago.js';
import { ANAMNESE, validarAnamnese, lerAnamnese, itensDaAnamnese, retirarSaude } from '../lib/anamnese.js';
import { dadosCompletos, csvAlunos, csvPagamentos } from '../lib/exportar.js';
import { fazerBackup, listarBackups, lerBackup, ultimoBackup, MANTER } from '../lib/backup.js';

// Por que o personal apagou a conta (opcional), para a administração entender as saídas.
export const MOTIVOS_EXCLUSAO = ['Não estou mais usando', 'Achei caro', 'Faltou alguma função', 'Vou usar outro app', 'Outro motivo'];
const mascararEmail = (email) => {
  const [usuario, dominio] = String(email || '').split('@');
  return dominio ? `${usuario.slice(0, 1)}***@${dominio}` : null;
};
import { validarAgenda, lerAgenda, validarHorarios, montarAgenda, livresDaAgenda, conferirVagas, foraDaGrade, validarCompromissos, validarFaixas, compromissosFora } from '../lib/agenda.js';
import { horariosDaGrade, DIAS as DIAS_AGENDA, rotuloHora as rotuloHoraAgenda } from '../public/js/agenda.js';
import { normalizarNome } from '../public/comprovante/extracao.js'; // a mesma regra de nomes do celular
import { validarModelo, lerModelo, faltaNoModelo, montarProposta, planoDestacado, cpfValido, cpfMascarado } from '../public/js/proposta-modelo.js';
import { validarNascimento } from '../public/js/aniversario.js';
import { chavesVapid, enderecoValido } from '../lib/webpush.js';
import { notificarPersonal } from '../lib/avisos.js';
import { lerAnalytics, PERIODOS } from '../lib/analytics.js';
import { contarUso, lerUso } from '../lib/uso.js';
import { faltantes, ajustesDePausa, filtroDoAluno, resumoDoMes, situacaoMensalidade, vencimentoDe, rotuloMes, serieMensal, posicaoAtual, mesesFuturos, projecaoDoMes } from '../lib/mensalidades.js';

const RESERVADOS = ['api', 'painel', 'aluno', 'convite', 'admin', 'renova', 'renovaai', 'privacidade', 'termos', 'proposta', 'c', 'a', 'p'];
// Modelos de IA, em ordem de preferência: se o primeiro falhar, tenta o seguinte.
// O antigo @cf/meta/llama-3.1-8b-instruct foi desativado pela Cloudflare em 30/05/2026.
const MODELOS = ['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/meta/llama-3.1-8b-instruct-fast'];
const TRINTA_DIAS = 30 * 24 * 3600;
// Versão dos termos de uso e da política de privacidade em vigor (data da publicação em /termos).
// Ao publicar uma versão nova, troque aqui: quem aceitou a anterior aceita de novo no próximo acesso.
export const VERSAO_TERMOS = '2026-12-06';

class Falha extends Error {
  constructor(mensagem, status = 400, dados = {}) {
    super(mensagem);
    this.status = status;
    this.dados = dados; // vai junto na resposta de erro
  }
}

function json(dados, status = 200, cabecalhos = {}) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...cabecalhos },
  });
}

async function corpo(request) {
  try {
    const texto = await request.text();
    if (texto.length > 800000) throw new Falha('Envio grande demais.', 413);
    return texto ? JSON.parse(texto) : {};
  } catch (e) {
    if (e instanceof Falha) throw e;
    throw new Falha('Não entendi os dados enviados.');
  }
}

function texto(valor, min, max, nomeCampo) {
  const t = String(valor ?? '').trim();
  if (t.length < min || t.length > max) throw new Falha(`Confira o campo ${nomeCampo}.`);
  return t;
}

// Aniversário enviado pelo painel ou pelo convite ("MM-DD" ou { dia, mes }); vazio vira null.
function lerNascimento(valor) {
  try {
    return validarNascimento(valor);
  } catch (e) {
    throw new Falha(e.message);
  }
}

function inteiro(valor, min, max, nomeCampo) {
  const n = Number(valor);
  if (!Number.isInteger(n) || n < min || n > max) throw new Falha(`Confira o campo ${nomeCampo}.`);
  return n;
}

const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
const aleatorio = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const primeiroNome = (nome) => String(nome || '').trim().split(/\s+/)[0]; // usado só para cumprimentar o aluno
const dataHoje = () => {
  const h = hojeBR();
  return chaveMes(h.ano, h.mes) + '-' + String(h.dia).padStart(2, '0');
};

async function hashSenha(senha, sal) {
  const chave = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(sal), iterations: 100000 },
    chave,
    256
  );
  return hex(bits);
}

// Código de recuperação de senha: 12 caracteres fáceis de ler, no formato XXXX-XXXX-XXXX.
const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function novoCodigo() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  const texto = [...bytes].map((b) => LETRAS[b % LETRAS.length]).join('');
  return texto.slice(0, 4) + '-' + texto.slice(4, 8) + '-' + texto.slice(8);
}

const limparCodigo = (codigo) => String(codigo || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const hashCodigo = (codigo, personalId) => hashSenha(limparCodigo(codigo), 'recuperacao-' + personalId);

async function trocarCodigo(db, personalId) {
  const codigo = novoCodigo();
  await db.prepare('UPDATE personais SET recuperacao_hash = ? WHERE id = ?').bind(await hashCodigo(codigo, personalId), personalId).run();
  return codigo;
}

function iguais(a, b) {
  if (a.length !== b.length) return false;
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return dif === 0;
}

function lerCookie(request, nome) {
  const cookies = request.headers.get('cookie') || '';
  for (const parte of cookies.split(';')) {
    const [k, ...v] = parte.trim().split('=');
    if (k === nome) return v.join('=');
  }
  return null;
}

const cookieSessao = (token, duracao) =>
  `sessao=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${duracao}`;

// Registro de acesso (Marco Civil da Internet, art. 15): IP, data e hora, guardados por 6 meses.
// "painel" entra no máximo uma vez por hora para o mesmo IP, para não encher o banco a cada toque.
async function registrarAcesso(db, request, personalId, evento) {
  const ip = request.headers.get('cf-connecting-ip') || null;
  const agente = (request.headers.get('user-agent') || '').slice(0, 200) || null;
  const agora = new Date();
  const comando = evento === 'painel'
    ? db.prepare(
        'INSERT INTO acessos (personal_id, evento, ip, agente, em) SELECT ?, ?, ?, ?, ? ' +
          "WHERE NOT EXISTS (SELECT 1 FROM acessos WHERE personal_id = ? AND evento = 'painel' AND ip IS ? AND em > ?)"
      ).bind(personalId, evento, ip, agente, agora.toISOString(), personalId, ip, new Date(agora.getTime() - 3600 * 1000).toISOString())
    : db.prepare('INSERT INTO acessos (personal_id, evento, ip, agente, em) VALUES (?, ?, ?, ?, ?)').bind(personalId, evento, ip, agente, agora.toISOString());
  try {
    await comando.run();
  } catch (e) {
    console.error('registro de acesso', e); // nunca impede o personal de entrar
  }
}

async function abrirSessao(db, personalId) {
  const token = aleatorio(32);
  const expira = Math.floor(Date.now() / 1000) + TRINTA_DIAS;
  await db.prepare('INSERT INTO sessoes (token, personal_id, expira_em) VALUES (?, ?, ?)').bind(token, personalId, expira).run();
  return cookieSessao(token, TRINTA_DIAS);
}

// "livre": rotas que funcionam mesmo com o teste ou o plano vencido (assinar, recuperar senha).
// As demais respondem 402 e o painel mostra a tela de planos.
async function personalLogado(request, db, { livre = false } = {}) {
  const token = lerCookie(request, 'sessao');
  if (!token) throw new Falha('Entre na sua conta.', 401);
  const agora = Math.floor(Date.now() / 1000);
  const p = await db
    .prepare('SELECT p.* FROM sessoes s JOIN personais p ON p.id = s.personal_id WHERE s.token = ? AND s.expira_em > ?')
    .bind(token, agora)
    .first();
  if (!p) throw new Falha('Entre na sua conta.', 401);
  if (!livre && !temAcesso(p)) {
    const situacao = situacaoDoAcesso(p);
    const mensagem =
      situacao === 'bloqueada'
        ? 'Sua conta está suspensa. Fale com o suporte.'
        : situacao === 'teste_encerrado'
          ? 'Seu teste grátis terminou. Assine para continuar.'
          : 'Seu plano venceu. Renove para continuar.';
    throw new Falha(mensagem, 402, { travado: true, assinatura: assinaturaPublica(p) });
  }
  return p;
}

async function configDoApp(db) {
  const linha = await db.prepare("SELECT valor FROM meta WHERE chave = 'config_assinatura'").first();
  return lerConfig(linha?.valor);
}

function personalPublico(p) {
  return {
    nome: p.nome,
    slug: p.slug,
    email: p.email,
    pixTipo: p.pix_tipo,
    pixChave: p.pix_chave,
    pixNome: p.pix_nome,
    pixCidade: p.pix_cidade,
    valorPadrao: p.valor_padrao,
    diaPadrao: p.dia_padrao,
    tom: p.tom,
    temFoto: !!p.foto,
    temCodigo: !!p.recuperacao_hash,
    anamneseAtiva: p.anamnese_ativa !== 0,
    agenda: lerAgenda(p.agenda), // grade salva (fica guardada mesmo com "Não uso agenda")
    usaAgenda: p.usa_agenda == null ? null : p.usa_agenda === 1, // null: ainda não decidiu (primeiro acesso)
    modalidades: modalidadesDo(p), // presencial, online ou ambos
    modalidadesDecidida: p.modalidades != null,
    proposta: lerModelo(p.proposta), // modelo da proposta (null: ainda não preencheu)
    assinatura: assinaturaPublica(p),
    termosPendentes: p.termos_versao !== VERSAO_TERMOS, // precisa aceitar a versão em vigor
    celular: p.celular || '',
    novidades: aceitaNovidades(p),
    pedirCelular: !p.celular && !p.celular_pedido_em, // contas criadas antes do campo: o app pede uma vez
  };
}

// ---------- Propostas ----------
// O personal envia uma proposta (valores e condições) e o aluno aceita pelo link /p/<código>, com nome e CPF.

const somarDias = (iso, dias) => new Date(Date.parse(iso + 'T12:00:00Z') + dias * 86400000).toISOString().slice(0, 10);

function situacaoProposta(x, hoje) {
  if (x.aceita_em) return 'aceita';
  if (x.valida_ate < hoje) return 'vencida';
  return x.vista_em ? 'vista' : 'enviada';
}

function propostaParaPainel(x, hoje) {
  const conteudo = lerModelo(x.conteudo) || {};
  const plano = planoDestacado(conteudo);
  return {
    id: x.id,
    token: x.token,
    nome: x.nome,
    whatsapp: x.whatsapp,
    modalidade: x.modalidade,
    alunoId: x.aluno_id,
    criadaEm: x.criado_em,
    validaAte: x.valida_ate,
    vistaEm: x.vista_em,
    situacao: situacaoProposta(x, hoje),
    plano, // plano sugerido (ou null)
    dia: conteudo.pagamento?.dia || null,
    aceite: x.aceita_em
      ? { em: x.aceita_em, nome: x.aceite_nome, cpf: x.aceite_cpf, imagem: !!x.aceite_imagem, imagemRetiradaEm: x.imagem_retirada_em || null }
      : null,
  };
}

// Quem está logado no painel (ou null), sem travar: usado para o personal ver a própria proposta sem marcá-la como vista.
async function personalDaSessao(request, db) {
  const token = lerCookie(request, 'sessao');
  if (!token) return null;
  const s = await db.prepare('SELECT personal_id FROM sessoes WHERE token = ? AND expira_em > ?').bind(token, Math.floor(Date.now() / 1000)).first();
  return s?.personal_id ?? null;
}

// ---------- Agenda ----------

// ---------- Modalidade: presencial e online ----------
// O personal atende presencial, online ou os dois. Aluno online não tem horário de treino com o personal:
// não entra na agenda, não ocupa vaga e não precisa informar horário. As demais regras (cobrança, pausas,
// pacotes, anamnese, jornada) valem para os dois.
const MODALIDADES_PERSONAL = ['presencial', 'online', 'ambos'];
const modalidadesDo = (p) => (MODALIDADES_PERSONAL.includes(p.modalidades) ? p.modalidades : 'presencial');
const atendePresencial = (p) => modalidadesDo(p) !== 'online';
const modalidadeDo = (al) => (al.modalidade === 'online' ? 'online' : 'presencial');
// Modalidade de um aluno cadastrado pelo personal: quem atende só de um jeito não precisa escolher.
function lerModalidade(d, p, atual) {
  if (d.modalidade === 'presencial' || d.modalidade === 'online') return d.modalidade;
  if (atual) return modalidadeDo(atual);
  return modalidadesDo(p) === 'online' ? 'online' : 'presencial';
}

// A grade só vale quando o personal usa a agenda (e atende presencial).
// "Não uso agenda" guarda a grade, mas ela deixa de valer.
const agendaAtiva = (p) => (p.usa_agenda === 1 && atendePresencial(p) ? lerAgenda(p.agenda) : null);

// Horários fixos de todos os alunos do personal, por aluno.
async function horariosPorAluno(db, personalId) {
  const linhas = (
    await db
      .prepare('SELECT h.aluno_id, h.dia, h.hora FROM horarios h JOIN alunos al ON al.id = h.aluno_id WHERE al.personal_id = ?')
      .bind(personalId)
      .all()
  ).results || [];
  const mapa = new Map();
  for (const l of linhas) {
    if (!mapa.has(l.aluno_id)) mapa.set(l.aluno_id, []);
    mapa.get(l.aluno_id).push({ dia: l.dia, hora: l.hora });
  }
  return mapa;
}

// Alunos que ocupam vaga na agenda (para conferir se um horário está livre). Quem está em pausa também guarda o horário.
async function ocupantes(db, personalId, ignorarId = 0) {
  const mapa = await horariosPorAluno(db, personalId);
  const alunos = (
    await db
      .prepare("SELECT id, nome, status FROM alunos WHERE personal_id = ? AND status != 'inativo' AND id != ? AND COALESCE(modalidade, 'presencial') = 'presencial'")
      .bind(personalId, ignorarId)
      .all()
  ).results || [];
  return alunos.map((a) => ({ id: a.id, nome: a.nome, status: a.status, horarios: mapa.get(a.id) || [] }));
}

// Troca os horários de um aluno. "mostrarNomes" é falso no convite: o aluno não vê quem ocupa cada horário.
async function comandosHorarios(db, personal, aluno, pedidos, { mostrarNomes = true, max, jaTreina = false } = {}) {
  const config = agendaAtiva(personal);
  let lista;
  try {
    lista = validarHorarios(pedidos, max);
    if (lista.length) {
      if (!config) throw new Error('Configure seus horários de atendimento na aba Agenda.');
      const atuais = aluno.id ? (await horariosPorAluno(db, personal.id)).get(aluno.id) || [] : [];
      conferirVagas(config, await ocupantes(db, personal.id, aluno.id || 0), atuais, lista, { mostrarNomes, jaTreina });
    }
  } catch (e) {
    throw new Falha(e.message, e.codigo ? 409 : 400, e.codigo ? { codigo: e.codigo } : {});
  }
  const inserir = (h) =>
    aluno.id
      ? db.prepare('INSERT INTO horarios (aluno_id, dia, hora) VALUES (?, ?, ?)').bind(aluno.id, h.dia, h.hora)
      : db.prepare('INSERT INTO horarios (aluno_id, dia, hora) SELECT id, ?, ? FROM alunos WHERE token = ?').bind(h.dia, h.hora, aluno.token);
  return [...(aluno.id ? [db.prepare('DELETE FROM horarios WHERE aluno_id = ?').bind(aluno.id)] : []), ...lista.map(inserir)];
}

function normalizarWhats(valor) {
  let digitos = String(valor || '').replace(/\D/g, '');
  if (digitos.length === 10 || digitos.length === 11) digitos = '55' + digitos;
  if (digitos.length < 12 || digitos.length > 13) throw new Falha('Confira o WhatsApp, com DDD.');
  return digitos;
}

// Celular do personal: opcional (vazio vira null).
function lerCelular(valor) {
  if (!String(valor ?? '').trim()) return null;
  try {
    return normalizarWhats(valor);
  } catch {
    throw new Falha('Confira o celular, com DDD.');
  }
}

function dataValida(valor, nomeCampo) {
  const t = String(valor || '');
  const d = new Date(t + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== t || t < '1990-01-01') {
    throw new Falha(`Confira o campo ${nomeCampo}.`);
  }
  return t;
}

async function semDuplicado(db, personalId, whatsapp, ignorarId = 0) {
  const outro = await db
    .prepare('SELECT nome FROM alunos WHERE personal_id = ? AND whatsapp = ? AND id != ?')
    .bind(personalId, whatsapp, ignorarId)
    .first();
  if (outro) throw new Falha(`Este WhatsApp já está cadastrado (${outro.nome}).`, 409);
}

const COLUNAS_PAGAMENTO = 'aluno_id, mes, status, vencimento, valor_previsto, recebido_em, valor_recebido, cobrar_na_pausa';

async function pagamentosDe(db, alunoId) {
  const r = await db.prepare(`SELECT ${COLUNAS_PAGAMENTO} FROM pagamentos WHERE aluno_id = ?`).bind(alunoId).all();
  return r.results || [];
}

async function pacotesEAulasDe(db, alunoId) {
  const pacotes = (await db.prepare('SELECT id, aulas, valor, recebido_em FROM pacotes WHERE aluno_id = ?').bind(alunoId).all()).results || [];
  const aulas = (await db.prepare('SELECT id, data FROM aulas WHERE aluno_id = ?').bind(alunoId).all()).results || [];
  return { pacotes, aulas };
}

async function pausasDe(db, alunoId) {
  const r = await db.prepare('SELECT id, aluno_id, inicio, fim, cobrar FROM pausas WHERE aluno_id = ? ORDER BY inicio').bind(alunoId).all();
  return r.results || [];
}

// Cria as mensalidades que faltam e acerta as que caíram (ou deixaram de cair) em pausa.
// Devolve a lista atualizada e os comandos para gravar tudo de uma vez.
function sincronizar(db, aluno, pagamentos, pausas, hoje) {
  const comandos = [];
  const lista = pagamentos.slice();
  for (const n of faltantes(aluno, pagamentos, pausas, hoje)) {
    lista.push({ aluno_id: aluno.id, recebido_em: null, valor_recebido: null, ...n });
    comandos.push(
      db
        .prepare('INSERT INTO pagamentos (aluno_id, mes, status, valor_previsto, vencimento) VALUES (?, ?, ?, ?, ?) ON CONFLICT (aluno_id, mes) DO NOTHING')
        .bind(aluno.id, n.mes, n.status, n.valor_previsto, n.vencimento)
    );
  }
  for (const m of ajustesDePausa(lista, pausas)) {
    lista.find((p) => p.mes === m.mes).status = m.status;
    comandos.push(db.prepare('UPDATE pagamentos SET status = ? WHERE aluno_id = ? AND mes = ?').bind(m.status, aluno.id, m.mes));
  }
  return { pagamentos: lista, comandos };
}

// Carrega um aluno com mensalidades e pausas já em dia.
async function estadoDoAluno(db, aluno, hoje = hojeBR()) {
  const pausas = await pausasDe(db, aluno.id);
  const { pagamentos, comandos } = sincronizar(db, aluno, await pagamentosDe(db, aluno.id), pausas, hoje);
  if (comandos.length) await db.batch(comandos);
  return { pagamentos, pausas, hoje };
}

function mensalidadeParaPainel(m, hoje) {
  return {
    mes: m.mes,
    rotulo: rotuloMes(m.mes),
    situacao: situacaoMensalidade(m, hoje),
    informado: m.status === 'informado',
    vencimento: m.vencimento,
    valor: m.valor_previsto,
    recebidoEm: m.recebido_em,
    valorRecebido: m.valor_recebido,
    adiantado: m.status === 'confirmado' && m.mes > chaveMes(hoje.ano, hoje.mes),
  };
}

// Para quem paga adiantado: último mês de uma sequência paga que começa no mês atual e passa dele.
function pagoAte(pagamentos, hoje) {
  const pagos = new Set(pagamentos.filter((p) => p.status === 'confirmado').map((p) => p.mes));
  const atual = chaveMes(hoje.ano, hoje.mes);
  let mes = atual;
  while (pagos.has(somaMes(mes, 1))) mes = somaMes(mes, 1);
  return pagos.has(atual) && mes > atual ? rotuloMes(mes) : null;
}

function alunoParaPainel(a, pagamentos, pausas, hoje, pacotes = [], aulas = []) {
  const ehPacote = a.modo === 'pacote';
  // Aluno de pacote: a trilha conta os meses em que teve aula.
  const c = calcular(a, ehPacote ? mesesComAula(aulas, hoje) : pagamentos, hoje, pausas);
  const pac = ehPacote ? situacaoPacote(a, pacotes, aulas, pausas, hoje) : null;
  const abertas = pagamentos
    .filter((m) => m.status === 'aberto' || m.status === 'informado')
    .sort((x, y) => (x.mes < y.mes ? -1 : 1))
    .map((m) => mensalidadeParaPainel(m, hoje));
  return {
    id: a.id,
    token: a.token,
    nome: a.nome,
    whatsapp: a.whatsapp,
    status: a.status,
    emPausa: c.emPausa,
    valor: a.valor,
    diaVenc: a.dia_venc,
    dataInicio: a.data_inicio,
    baseMeses: a.base_meses,
    mesInicio: a.mes_inicio,
    mesesPausa: a.meses_pausa,
    meses: c.meses,
    sequencia: c.sequencia,
    alvo: c.alvo,
    nomeAlvo: c.nomeAlvo,
    dias: c.dias,
    situacao: c.situacao,
    filtro: filtroDoAluno(a, pagamentos, c.emPausa, hoje),
    abertas,
    modo: ehPacote ? 'pacote' : 'mensal',
    anamnese: lerAnamnese(a.anamnese),
    nascimento: a.nascimento || null, // aniversário "MM-DD"
    ...(ehPacote && {
      situacao: pac.situacao,
      // Mensalidade antiga ainda em aberto (de antes de mudar para pacote) pesa mais que o pacote.
      filtro: abertas.some((m) => m.situacao === 'atrasado') ? 'atrasado' : abertas.length && pac.filtro !== 'atrasado' ? 'pendente' : pac.filtro,
      saldo: pac.saldo,
      pacoteAulas: a.pacote_aulas,
      precoAula: precoAula(a),
      pacoteInformado: !!a.pacote_informado_em,
      aVencerPacote: pac.aVencer,
      emAtrasoPacote: pac.emAtraso,
    }),
    totalAberto: abertas.reduce((t, m) => t + (m.valor || 0), 0),
    pausas: pausas.map((p) => ({ id: p.id, inicio: p.inicio, fim: p.fim, cobrar: !!p.cobrar })),
    pagoAte: pagoAte(pagamentos, hoje),
    mesSeguinte: mesSeguinte(a, pagamentos, hoje),
    proximoMarco: marcoDe(c.meses + 1),
    lembradoHoje: a.lembrado_em === dataHoje(),
  };
}

// Forma de cobrança enviada pelo painel: mensalidade (valor + dia) ou pacote de aulas (valor do pacote + aulas).
function lerCobranca(d, atual = {}) {
  const modo = d.modo === 'pacote' ? 'pacote' : d.modo === 'mensal' ? 'mensal' : atual.modo || 'mensal';
  if (modo === 'pacote') {
    return {
      modo,
      valor: inteiro(d.valor, 100, 10000000, 'valor do pacote'),
      pacoteAulas: inteiro(d.pacoteAulas, 1, 200, 'aulas no pacote'),
      dia: d.diaVenc ? inteiro(d.diaVenc, 1, 31, 'dia de vencimento') : atual.dia_venc || null,
    };
  }
  return { modo, valor: inteiro(d.valor, 100, 10000000, 'mensalidade'), pacoteAulas: atual.pacote_aulas || null, dia: inteiro(d.diaVenc, 1, 31, 'dia de vencimento') };
}

// Registra um pacote pago. Pagar o pacote apaga o aviso "já paguei" do aluno.
function comandosPacote(db, alunoId, aulas, valor, data) {
  return [
    db.prepare('INSERT INTO pacotes (aluno_id, aulas, valor, recebido_em, criado_em) VALUES (?, ?, ?, ?, ?)').bind(alunoId, aulas, valor, data, new Date().toISOString()),
    db.prepare('UPDATE alunos SET pacote_informado_em = NULL WHERE id = ?').bind(alunoId),
  ];
}

async function alunoDoPersonal(db, personal, id) {
  const a = await db.prepare('SELECT * FROM alunos WHERE id = ? AND personal_id = ?').bind(Number(id), personal.id).first();
  if (!a) throw new Falha('Aluno não encontrado.', 404);
  return a;
}

// Marca uma mensalidade como paga (cria a linha se o mês ainda não existe, como no pagamento adiantado).
function comandoPagar(db, aluno, atual, mes, valor, data) {
  const previsto = atual?.valor_previsto ?? aluno.valor ?? 0;
  const vencimento = atual?.vencimento || vencimentoDe(mes, aluno.dia_venc);
  return db
    .prepare(
      "INSERT INTO pagamentos (aluno_id, mes, status, valor_previsto, vencimento, recebido_em, valor_recebido, confirmado_em) VALUES (?, ?, 'confirmado', ?, ?, ?, ?, ?) " +
        "ON CONFLICT (aluno_id, mes) DO UPDATE SET status = 'confirmado', recebido_em = excluded.recebido_em, valor_recebido = excluded.valor_recebido, confirmado_em = excluded.confirmado_em"
    )
    .bind(aluno.id, mes, previsto || valor, vencimento, data, valor, new Date().toISOString());
}

// Chave do comprovante enviada pelo celular: só o hash, nunca o ID da transação em si.
function lerChave(c) {
  if (!c || typeof c !== 'object') return null;
  if (c.tipo !== 'e2e' && c.tipo !== 'aproximada') return null;
  if (!/^[0-9a-f]{64}$/.test(String(c.hash || ''))) return null;
  return { tipo: c.tipo, hash: c.hash };
}

// Data (horário de Brasília) em que um comprovante já usado foi lançado.
async function comprovanteUsado(db, personalId, hash) {
  const r = await db
    .prepare('SELECT c.criado_em, al.nome FROM comprovantes c JOIN alunos al ON al.id = c.aluno_id WHERE c.personal_id = ? AND c.hash = ? ORDER BY c.id DESC')
    .bind(personalId, hash)
    .first();
  if (!r) return null;
  return { data: new Date(Date.parse(r.criado_em) - 3 * 3600 * 1000).toISOString().slice(0, 10), alunoNome: r.nome };
}

// Próximo mês que ainda não existe para o aluno: é o que se paga adiantado.
function mesSeguinte(a, pagamentos, hoje) {
  if (a.modo === 'pacote' || a.status !== 'ativo' || !(a.valor > 0)) return null;
  const atual = chaveMes(hoje.ano, hoje.mes);
  const existentes = new Set(pagamentos.map((p) => p.mes));
  let mes = a.mes_controle && a.mes_controle > atual ? a.mes_controle : atual;
  while (existentes.has(mes)) mes = somaMes(mes, 1);
  return mes > somaMes(atual, 12) ? null : { mes, rotulo: rotuloMes(mes) };
}

async function pedirIA(env, sistema, pedido) {
  if (!env.AI) throw new Falha('A IA ainda não está ligada neste app. Use o texto padrão.', 503);
  const modelos = env.AI_MODEL ? [env.AI_MODEL, ...MODELOS] : MODELOS;
  let ultimoErro = '';
  for (const modelo of modelos) {
    try {
      const r = await env.AI.run(modelo, {
        messages: [
          { role: 'system', content: sistema },
          { role: 'user', content: pedido },
        ],
        max_tokens: 350,
        temperature: 0.9,
      });
      const saida = r?.response ?? r?.choices?.[0]?.message?.content ?? '';
      if (!String(saida).trim()) throw new Error('resposta vazia');
      return String(saida).trim();
    } catch (e) {
      ultimoErro = String(e?.message || e);
      console.error('IA', modelo, ultimoErro); // aparece em Observability, no painel da Cloudflare
    }
  }
  // 4006: acabou a cota gratuita do dia (volta no dia seguinte).
  const limite = /4006|daily free allocation|neurons/i.test(ultimoErro);
  throw new Falha(
    limite
      ? 'A IA chegou ao limite gratuito de hoje. Amanhã ela volta; até lá, use o texto padrão.'
      : 'A IA não respondeu agora. Tente de novo em alguns minutos ou use o texto padrão.',
    503
  );
}

const TONS = {
  zoeiro: 'bem-humorado e brincalhão, como piada interna de academia',
  motivador: 'motivador e positivo',
  carinhoso: 'carinhoso e acolhedor',
};

// ---------- Rotas ----------

async function rotear(request, env, partes) {
  const db = env.DB;
  const metodo = request.method;
  const [a, b, c] = partes;

  // --- Conta do personal ---
  if (a === 'conta' && b === 'criar' && metodo === 'POST') {
    const d = await corpo(request);
    const nome = texto(d.nome, 2, 60, 'nome');
    const email = texto(d.email, 5, 120, 'e-mail').toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Falha('Confira o e-mail.');
    const senha = String(d.senha || '');
    if (senha.length < 8 || senha.length > 100) throw new Falha('A senha precisa ter pelo menos 8 caracteres.');
    const slug = texto(d.slug, 3, 30, 'link').toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]*[a-z0-9]$/.test(slug) || RESERVADOS.includes(slug)) {
      throw new Falha('O link pode ter letras, números e hífen, com 3 a 30 caracteres.');
    }
    if (d.aceiteTermos !== true) throw new Falha('Para criar a conta, aceite os Termos de uso e a Política de privacidade.');
    const celular = lerCelular(d.celular);
    const existe = await db.prepare('SELECT email, slug FROM personais WHERE email = ? OR slug = ? ORDER BY email = ? DESC').bind(email, slug, email).first();
    // contaExiste: o painel troca o cadastro pela tela de entrar.
    if (existe?.email === email) throw new Falha('Já existe uma conta com esse e-mail.', 400, { contaExiste: true });
    if (existe) throw new Falha('Esse link já está em uso. Escolha outro.');
    const sal = aleatorio(16);
    const hash = await hashSenha(senha, sal);
    const criacao = new Date();
    const r = await db
      .prepare(
        "INSERT INTO personais (slug, nome, email, senha_hash, senha_sal, criado_em, plano, acesso_ate, termos_versao, termos_aceitos_em, celular, celular_pedido_em, novidades_em) VALUES (?, ?, ?, ?, ?, ?, 'teste', ?, ?, ?, ?, ?, ?)"
      )
      .bind(slug, nome, email, hash, sal, criacao.toISOString(), inicioDoTeste(criacao, await configDoApp(db)), VERSAO_TERMOS, criacao.toISOString(),
        celular, criacao.toISOString(), d.novidades === true ? criacao.toISOString() : null)
      .run();
    const id = r.meta.last_row_id;
    await db.batch(FRASES_PADRAO.map((f) => db.prepare("INSERT INTO frases (personal_id, texto, origem) VALUES (?, ?, 'padrao')").bind(id, f)));
    const codigo = await trocarCodigo(db, id);
    await registrarAcesso(db, request, id, 'criar_conta');
    return json({ ok: true, codigo }, 200, { 'set-cookie': await abrirSessao(db, id) });
  }

  // Esqueci minha senha: e-mail + código de recuperação + senha nova.
  if (a === 'conta' && b === 'redefinir' && metodo === 'POST') {
    const d = await corpo(request);
    const email = String(d.email || '').trim().toLowerCase();
    const senha = String(d.senha || '');
    if (senha.length < 8 || senha.length > 100) throw new Falha('A senha nova precisa ter pelo menos 8 caracteres.');
    const p = await db.prepare('SELECT * FROM personais WHERE email = ?').bind(email).first();
    const hash = await hashCodigo(d.codigo, p ? p.id : 0);
    if (!p || !p.recuperacao_hash || !iguais(hash, p.recuperacao_hash)) {
      throw new Falha('E-mail ou código de recuperação incorretos.', 401);
    }
    const sal = aleatorio(16);
    await db.batch([
      db.prepare('UPDATE personais SET senha_hash = ?, senha_sal = ? WHERE id = ?').bind(await hashSenha(senha, sal), sal, p.id),
      db.prepare('DELETE FROM sessoes WHERE personal_id = ?').bind(p.id),
    ]);
    // O código usado deixa de valer; a pessoa recebe um novo para guardar.
    const codigo = await trocarCodigo(db, p.id);
    await registrarAcesso(db, request, p.id, 'redefinir_senha');
    return json({ ok: true, codigo }, 200, { 'set-cookie': await abrirSessao(db, p.id) });
  }

  if (a === 'conta' && b === 'recuperacao' && metodo === 'POST') {
    const p = await personalLogado(request, db, { livre: true });
    return json({ codigo: await trocarCodigo(db, p.id) });
  }

  // Aceite da versão em vigor dos termos (quem tinha conta antes dela, ou depois de uma atualização).
  if (a === 'conta' && b === 'termos' && metodo === 'POST') {
    const p = await personalLogado(request, db, { livre: true });
    const d = await corpo(request);
    if (d.aceite !== true) throw new Falha('Para continuar, aceite os Termos de uso e a Política de privacidade.');
    const em = new Date().toISOString();
    await db.prepare('UPDATE personais SET termos_versao = ?, termos_aceitos_em = ? WHERE id = ?').bind(VERSAO_TERMOS, em, p.id).run();
    return json({ versao: VERSAO_TERMOS, aceitosEm: em });
  }

  // Celular e autorização para novidades e ofertas. Sem dados, só anota que o pedido já foi visto.
  if (a === 'conta' && b === 'contato' && metodo === 'PUT') {
    const p = await personalLogado(request, db, { livre: true });
    const d = await corpo(request);
    const em = new Date().toISOString();
    const celular = d.celular === undefined ? p.celular : lerCelular(d.celular);
    let { novidades_em: autorizou, novidades_retirada_em: retirou } = p;
    if (d.novidades === true && !aceitaNovidades(p)) [autorizou, retirou] = [em, null];
    if (d.novidades === false && aceitaNovidades(p)) retirou = em;
    await db
      .prepare('UPDATE personais SET celular = ?, celular_pedido_em = COALESCE(celular_pedido_em, ?), novidades_em = ?, novidades_retirada_em = ? WHERE id = ?')
      .bind(celular, em, autorizou, retirou, p.id)
      .run();
    return json({ celular: celular || '', novidades: !!autorizou && !retirou });
  }

  // O personal apaga a própria conta: cancela a renovação automática e apaga ele e os alunos de vez.
  // Ficam só os pagamentos da assinatura do app (obrigação fiscal) e o registro da exclusão para a administração.
  if (a === 'conta' && b === 'excluir' && metodo === 'POST') {
    const p = await personalLogado(request, db, { livre: true });
    const d = await corpo(request);
    if (d.confirmo !== true) throw new Falha('Confirme que entende que a exclusão é definitiva.');
    const hash = await hashSenha(String(d.senha || ''), p.senha_sal);
    if (!iguais(hash, p.senha_hash)) throw new Falha('Senha incorreta.');
    const rec = await recorrenteAtual(db, p.id);
    if (rec) {
      try {
        await cancelarRecorrente(env, db, rec);
      } catch (e) {
        if (!(e instanceof ErroMP)) throw e;
        throw new Falha('Não conseguimos cancelar a renovação automática no Mercado Pago agora. Sua conta não foi apagada; tente de novo em instantes.', 502);
      }
    }
    const { n: alunos } = await db.prepare('SELECT COUNT(*) AS n FROM alunos WHERE personal_id = ?').bind(p.id).first();
    const motivo = MOTIVOS_EXCLUSAO.includes(d.motivo) ? d.motivo : null;
    const detalhe = String(d.detalhe || '').trim().replace(/\s+/g, ' ').slice(0, 300) || null;
    const doAluno = 'SELECT id FROM alunos WHERE personal_id = ?';
    await registrarAcesso(db, request, p.id, 'excluir_conta');
    await db.batch([
      db
        .prepare('INSERT INTO contas_excluidas (personal_id, nome, email, plano, situacao, alunos, criada_em, motivo, detalhe, excluida_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(p.id, primeiroNome(p.nome), mascararEmail(p.email), p.plano, situacaoDoAcesso(p), alunos, p.criado_em, motivo, detalhe, new Date().toISOString()),
      ...['pagamentos', 'pausas', 'pacotes', 'aulas', 'horarios'].map((t) => db.prepare(`DELETE FROM ${t} WHERE aluno_id IN (${doAluno})`).bind(p.id)),
      ...['comprovantes', 'pagadores', 'alunos', 'propostas', 'frases', 'push_inscricoes', 'avisos_enviados', 'sessoes', 'assinaturas_recorrentes'].map((t) =>
        db.prepare(`DELETE FROM ${t} WHERE personal_id = ?`).bind(p.id)
      ),
      db.prepare('DELETE FROM personais WHERE id = ?').bind(p.id),
    ]);
    return json({ ok: true }, 200, { 'set-cookie': cookieSessao('', 0) });
  }

  // Exportação dos dados (portabilidade): funciona mesmo com o teste ou o plano vencido.
  // ?formato=completo (JSON com tudo), alunos (CSV) ou pagamentos (CSV).
  if (a === 'conta' && b === 'exportar' && metodo === 'GET') {
    const p = await personalLogado(request, db, { livre: true });
    const formato = new URL(request.url).searchParams.get('formato') || 'completo';
    const hoje = dataISO(hojeBR());
    // Mensalidades do mês em dia antes de exportar, como o painel faz ao abrir.
    if (formato !== 'alunos') {
      const alunos = (await db.prepare('SELECT * FROM alunos WHERE personal_id = ?').bind(p.id).all()).results || [];
      for (const aluno of alunos) await estadoDoAluno(db, aluno);
    }
    const anexo = (conteudo, tipo, nome) =>
      new Response(conteudo, {
        headers: { 'content-type': tipo, 'content-disposition': `attachment; filename="${nome}"`, 'cache-control': 'no-store' },
      });
    if (formato === 'alunos') return anexo(await csvAlunos(db, p), 'text/csv; charset=utf-8', `renova-ai-alunos-${hoje}.csv`);
    if (formato === 'pagamentos') return anexo(await csvPagamentos(db, p, hoje), 'text/csv; charset=utf-8', `renova-ai-pagamentos-${hoje}.csv`);
    if (formato === 'completo') {
      return anexo(JSON.stringify(await dadosCompletos(db, p), null, 2), 'application/json; charset=utf-8', `renova-ai-dados-${hoje}.json`);
    }
    throw new Falha('Formato de exportação desconhecido.');
  }

  // Preços e dias de teste para a página de vendas. Pública: são os mesmos valores mostrados no app.
  if (a === 'planos' && !b && metodo === 'GET') {
    const config = await configDoApp(db);
    return json({ diasTeste: config.diasTeste, planos: tabelaPlanos(config) });
  }

  // Contador de uso: soma uma abertura da tela, sem registrar quem abriu. O painel só conta com a sessão aberta.
  if (a === 'uso' && !b && metodo === 'POST') {
    const tela = String((await corpo(request)).tela || '');
    if (tela.startsWith('painel:')) await personalLogado(request, db, { livre: true });
    if (!(await contarUso(db, tela, dataISO(hojeBR())))) throw new Falha('Tela desconhecida.');
    return json({ ok: true });
  }

  if (a === 'admin') return rotasAdmin(request, env, db, partes.slice(1));
  if (a === 'assinatura') return rotasAssinatura(request, env, db, partes.slice(1));

  if (a === 'conta' && b === 'entrar' && metodo === 'POST') {
    const d = await corpo(request);
    const email = String(d.email || '').trim().toLowerCase();
    const p = await db.prepare('SELECT * FROM personais WHERE email = ?').bind(email).first();
    const hash = await hashSenha(String(d.senha || ''), p ? p.senha_sal : 'sem-conta');
    if (!p || !iguais(hash, p.senha_hash)) throw new Falha('E-mail ou senha incorretos.', 401);
    await registrarAcesso(db, request, p.id, 'entrar');
    return json({ ok: true }, 200, { 'set-cookie': await abrirSessao(db, p.id) });
  }

  if (a === 'conta' && b === 'sair' && metodo === 'POST') {
    const token = lerCookie(request, 'sessao');
    if (token) await db.prepare('DELETE FROM sessoes WHERE token = ?').bind(token).run();
    return json({ ok: true }, 200, { 'set-cookie': cookieSessao('', 0) });
  }

  // Liga ou desliga a ficha de anamnese no link de convite.
  if (a === 'conta' && b === 'anamnese' && metodo === 'PUT') {
    const p = await personalLogado(request, db);
    const d = await corpo(request);
    if (typeof d.ativa !== 'boolean') throw new Falha('Escolha se o convite pede a anamnese.');
    await db.prepare('UPDATE personais SET anamnese_ativa = ? WHERE id = ?').bind(d.ativa ? 1 : 0, p.id).run();
    return json({ anamneseAtiva: d.ativa });
  }

  // Como o personal atende: presencial, online ou os dois.
  if (a === 'conta' && b === 'modalidades' && metodo === 'PUT') {
    const p = await personalLogado(request, db);
    const d = await corpo(request);
    if (!MODALIDADES_PERSONAL.includes(d.modalidades)) throw new Falha('Escolha como você atende: presencial, online ou os dois.');
    await db.prepare('UPDATE personais SET modalidades = ? WHERE id = ?').bind(d.modalidades, p.id).run();
    return json({ modalidades: d.modalidades });
  }

  // --- Aviso de aniversário: notificação no celular (uma inscrição por aparelho) ---
  if (a === 'notificacoes') {
    const p = await personalLogado(request, db, { livre: true });
    // Chave pública que o celular usa para se inscrever.
    if (b === 'chave' && metodo === 'GET') return json({ chave: (await chavesVapid(env, db)).publica });
    // Este aparelho passa a receber os avisos (ou deixa de receber).
    if (!b && (metodo === 'POST' || metodo === 'DELETE')) {
      const d = await corpo(request);
      const endpoint = String(d.endpoint || '');
      if (metodo === 'DELETE') {
        await db.prepare('DELETE FROM push_inscricoes WHERE endpoint = ? AND personal_id = ?').bind(endpoint, p.id).run();
        return json({ ok: true });
      }
      const p256dh = String(d.keys?.p256dh || '');
      const auth = String(d.keys?.auth || '');
      if (!enderecoValido(endpoint) || !/^[\w-]{80,100}$/.test(p256dh) || !/^[\w-]{16,32}$/.test(auth)) {
        throw new Falha('Este navegador não aceitou as notificações. Tente pelo app na tela de início.');
      }
      const aparelho = String(d.aparelho || '').slice(0, 60) || null;
      const total = await db.prepare('SELECT COUNT(*) AS n FROM push_inscricoes WHERE personal_id = ? AND endpoint != ?').bind(p.id, endpoint).first();
      // Cada aparelho guarda uma inscrição; acima de 10, sai a mais antiga.
      const limpar = total.n >= 10
        ? [db.prepare('DELETE FROM push_inscricoes WHERE id = (SELECT id FROM push_inscricoes WHERE personal_id = ? ORDER BY id LIMIT 1)').bind(p.id)]
        : [];
      await db.batch([
        ...limpar,
        db.prepare(
          'INSERT INTO push_inscricoes (personal_id, endpoint, p256dh, auth, aparelho, criado_em) VALUES (?, ?, ?, ?, ?, ?) ' +
            'ON CONFLICT (endpoint) DO UPDATE SET personal_id = excluded.personal_id, p256dh = excluded.p256dh, auth = excluded.auth, aparelho = excluded.aparelho'
        ).bind(p.id, endpoint, p256dh, auth, aparelho, new Date().toISOString()),
      ]);
      return json({ ok: true });
    }
    // Notificação de teste, para o personal ver como o aviso chega.
    if (b === 'teste' && metodo === 'POST') {
      const r = await notificarPersonal(env, db, p.id, {
        titulo: '🎂 Avisos de aniversário ligados',
        corpo: 'No dia do aniversário de um aluno, o aviso chega assim, às 8h.',
        url: '/painel',
        tag: 'teste',
      });
      if (!r.aparelhos) throw new Falha('Ative as notificações neste aparelho primeiro.');
      if (!r.enviadas) throw new Falha('Não consegui enviar agora. Desative e ative as notificações de novo.', 502);
      return json(r);
    }
  }

  // Usa ou não usa a agenda. "Não uso" libera o painel e o link de cadastro deixa de pedir horário.
  // Voltar a usar precisa de uma grade já salva (senão o personal monta a agenda, que já liga o uso).
  if (a === 'conta' && b === 'agenda' && partes[2] === 'uso' && metodo === 'PUT') {
    const p = await personalLogado(request, db);
    const d = await corpo(request);
    if (typeof d.usa !== 'boolean') throw new Falha('Escolha se você usa a agenda.');
    if (d.usa && !lerAgenda(p.agenda)) throw new Falha('Monte seus horários de atendimento para usar a agenda.');
    await db.prepare('UPDATE personais SET usa_agenda = ? WHERE id = ?').bind(d.usa ? 1 : 0, p.id).run();
    return json({ usaAgenda: d.usa });
  }

  // Compromissos do personal na grade (treino, outro local, indisponível): a lista inteira é trocada.
  // Um compromisso novo só entra em horário sem aluno; os que já existiam continuam, mesmo com conflito.
  if (a === 'conta' && b === 'agenda' && partes[2] === 'compromissos' && metodo === 'PUT') {
    const p = await personalLogado(request, db);
    const d = await corpo(request);
    const config = lerAgenda(p.agenda);
    if (!config) throw new Falha('Monte seus horários de atendimento antes.');
    let lista;
    try {
      lista = validarCompromissos(config, d.compromissos);
    } catch (e) {
      throw new Falha(e.message);
    }
    const antes = new Set((config.compromissos || []).map((c) => `${c.dia}-${c.hora}`));
    const mapa = new Map(montarAgenda({ ...config, compromissos: [] }, await ocupantes(db, p.id)).horarios.map((h) => [`${h.dia}-${h.hora}`, h]));
    for (const c of lista) {
      const h = mapa.get(`${c.dia}-${c.hora}`);
      if (!antes.has(`${c.dia}-${c.hora}`) && h?.ocupantes.length) {
        const quem = h.ocupantes.map((o) => o.nome.trim().split(/\s+/)[0]).join(', ');
        throw new Falha(`${DIAS_AGENDA[c.dia]} ${rotuloHoraAgenda(c.hora)} tem aluno (${quem}). Troque o horário do aluno antes de reservar.`, 409, { codigo: 'ocupado' });
      }
    }
    const agenda = { ...config };
    if (lista.length) agenda.compromissos = lista;
    else delete agenda.compromissos;
    await db.prepare('UPDATE personais SET agenda = ? WHERE id = ?').bind(JSON.stringify(agenda), p.id).run();
    return json({ agenda });
  }

  // Períodos do dia usados no cartão de ocupação (ex.: Manhã até 12h, Almoço até 14h...).
  if (a === 'conta' && b === 'agenda' && partes[2] === 'faixas' && metodo === 'PUT') {
    const p = await personalLogado(request, db);
    const d = await corpo(request);
    const config = lerAgenda(p.agenda);
    if (!config) throw new Falha('Monte seus horários de atendimento antes.');
    let faixas;
    try {
      faixas = validarFaixas(d.faixas);
    } catch (e) {
      throw new Falha(e.message);
    }
    const agenda = { ...config, faixas };
    await db.prepare('UPDATE personais SET agenda = ? WHERE id = ?').bind(JSON.stringify(agenda), p.id).run();
    return json({ agenda });
  }

  // Horários de atendimento: dias, períodos, duração da aula e alunos por horário.
  if (a === 'conta' && b === 'agenda' && !partes[2] && metodo === 'PUT') {
    const p = await personalLogado(request, db);
    const d = await corpo(request);
    let agenda;
    try {
      agenda = validarAgenda(d);
    } catch (e) {
      throw new Falha(e.message);
    }
    // Compromissos e períodos do dia ficam guardados junto da grade; esta rota só muda a grade.
    const anterior = lerAgenda(p.agenda) || {};
    const forasCompromisso = compromissosFora(agenda, anterior.compromissos);
    const foraSet = new Set(forasCompromisso.map((c) => `${c.dia}-${c.hora}`));
    const compromissos = (anterior.compromissos || []).filter((c) => !foraSet.has(`${c.dia}-${c.hora}`));
    if (compromissos.length) agenda.compromissos = compromissos;
    if (anterior.faixas) agenda.faixas = anterior.faixas;
    // Nenhum horário pode ficar antes ou depois do atendimento. Se a nova grade deixa alunos (ou compromissos) de fora,
    // o personal vê quem e confirma; esses horários saem e os alunos voltam para "sem horário".
    const afetados = foraDaGrade(agenda, await ocupantes(db, p.id));
    if ((afetados.length || forasCompromisso.length) && !d.tirarForaDaGrade) {
      throw new Falha(afetados.length ? 'Alguns alunos têm horário fora do novo atendimento.' : 'Alguns compromissos ficam fora do novo atendimento.', 409, {
        codigo: 'fora_da_grade',
        afetados: afetados.map((a) => ({ nome: a.nome, horarios: a.horarios })),
        compromissos: forasCompromisso,
      });
    }
    await db.batch([
      db.prepare('UPDATE personais SET agenda = ?, usa_agenda = 1 WHERE id = ?').bind(JSON.stringify(agenda), p.id),
      ...afetados.flatMap((a) => a.horarios.map((h) => db.prepare('DELETE FROM horarios WHERE aluno_id = ? AND dia = ? AND hora = ?').bind(a.id, h.dia, h.hora))),
    ]);
    return json({ agenda, removidos: afetados.length });
  }

  // Modelo da proposta: dados profissionais, valores de cada modalidade e condições. Preenchido uma vez.
  if (a === 'conta' && b === 'proposta' && metodo === 'PUT') {
    const p = await personalLogado(request, db);
    let modelo;
    try {
      modelo = validarModelo(await corpo(request), { normalizarWhats, ano: hojeBR().ano });
    } catch (e) {
      throw e instanceof Falha ? e : new Falha(e.message);
    }
    await db.prepare('UPDATE personais SET proposta = ? WHERE id = ?').bind(JSON.stringify(modelo), p.id).run();
    return json({ proposta: modelo });
  }

  if (a === 'conta' && !b && metodo === 'PUT') {
    const p = await personalLogado(request, db);
    const d = await corpo(request);
    const nome = texto(d.nome, 2, 60, 'nome');
    const tipos = ['cpf_cnpj', 'celular', 'email', 'aleatoria'];
    const pixTipo = tipos.includes(d.pixTipo) ? d.pixTipo : null;
    const pixChave = pixTipo && String(d.pixChave || '').trim() ? normalizarChave(pixTipo, d.pixChave).slice(0, 80) : null;
    const pixNome = String(d.pixNome || '').trim().slice(0, 60) || null;
    const pixCidade = String(d.pixCidade || '').trim().slice(0, 40) || null;
    // Mensalidade e vencimento são definidos aluno a aluno; não há mais valor sugerido.
    const valorPadrao = null;
    const diaPadrao = null;
    const tom = TONS[d.tom] ? d.tom : 'zoeiro';
    await db
      .prepare('UPDATE personais SET nome = ?, pix_tipo = ?, pix_chave = ?, pix_nome = ?, pix_cidade = ?, valor_padrao = ?, dia_padrao = ?, tom = ? WHERE id = ?')
      .bind(nome, pixTipo, pixChave, pixNome, pixCidade, valorPadrao, diaPadrao, tom, p.id)
      .run();
    return json({ ok: true });
  }

  // --- Painel ---
  if (a === 'painel' && metodo === 'GET') {
    const p = await personalLogado(request, db);
    await registrarAcesso(db, request, p.id, 'painel');
    const hoje = hojeBR();
    const alunos = (await db.prepare('SELECT * FROM alunos WHERE personal_id = ? ORDER BY nome COLLATE NOCASE').bind(p.id).all()).results || [];
    const pags = (
      await db
        .prepare(`SELECT ${COLUNAS_PAGAMENTO.replace(/(\w+)/g, 'g.$1')} FROM pagamentos g JOIN alunos al ON al.id = g.aluno_id WHERE al.personal_id = ?`)
        .bind(p.id)
        .all()
    ).results || [];
    const paus = (
      await db
        .prepare('SELECT u.id, u.aluno_id, u.inicio, u.fim, u.cobrar FROM pausas u JOIN alunos al ON al.id = u.aluno_id WHERE al.personal_id = ? ORDER BY u.inicio')
        .bind(p.id)
        .all()
    ).results || [];
    const agrupar = (linhas) => {
      const mapa = new Map();
      for (const l of linhas) {
        if (!mapa.has(l.aluno_id)) mapa.set(l.aluno_id, []);
        mapa.get(l.aluno_id).push(l);
      }
      return mapa;
    };
    const pacs = (
      await db
        .prepare('SELECT k.id, k.aluno_id, k.aulas, k.valor, k.recebido_em FROM pacotes k JOIN alunos al ON al.id = k.aluno_id WHERE al.personal_id = ?')
        .bind(p.id)
        .all()
    ).results || [];
    const auls = (
      await db
        .prepare('SELECT u.id, u.aluno_id, u.data FROM aulas u JOIN alunos al ON al.id = u.aluno_id WHERE al.personal_id = ?')
        .bind(p.id)
        .all()
    ).results || [];
    const horsPorAluno = await horariosPorAluno(db, p.id);
    const pagsPorAluno = agrupar(pags);
    const pausPorAluno = agrupar(paus);
    const pacsPorAluno = agrupar(pacs);
    const aulsPorAluno = agrupar(auls);
    const comandos = [];
    const todos = [];
    const saida = alunos.map((al) => {
      const pausas = pausPorAluno.get(al.id) || [];
      const r = sincronizar(db, al, pagsPorAluno.get(al.id) || [], pausas, hoje);
      comandos.push(...r.comandos);
      todos.push(...r.pagamentos);
      return {
        ...alunoParaPainel(al, r.pagamentos, pausas, hoje, pacsPorAluno.get(al.id) || [], aulsPorAluno.get(al.id) || []),
        modalidade: modalidadeDo(al),
        horarios: al.status === 'inativo' || modalidadeDo(al) === 'online' ? [] : horsPorAluno.get(al.id) || [],
        jaTreina: al.ja_treina == null ? null : !!al.ja_treina,
      };
    });
    const configAgenda = agendaAtiva(p);
    if (comandos.length) await db.batch(comandos);
    // Pacotes pagos entram no faturamento pela data do recebimento; os que acabaram ou estão devendo aulas, nos totais em aberto.
    const recebimentos = [...todos, ...pacotesComoRecebimentos(pacs)];
    const somaPacote = (campo) => saida.reduce((t, x) => t + (x[campo] || 0), 0);
    const resumo = resumoDoMes(recebimentos, hoje);
    resumo.pendente += somaPacote('aVencerPacote');
    resumo.atrasado += somaPacote('emAtrasoPacote');
    const posicao = posicaoAtual(todos, hoje);
    posicao.aVencer += somaPacote('aVencerPacote');
    posicao.emAtraso += somaPacote('emAtrasoPacote');
    const frases = (await db.prepare('SELECT id, texto, ativa, origem FROM frases WHERE personal_id = ? ORDER BY id').bind(p.id).all()).results || [];
    const propostas = (await db.prepare('SELECT * FROM propostas WHERE personal_id = ? ORDER BY id DESC LIMIT 100').bind(p.id).all()).results || [];
    return json({
      personal: personalPublico(p),
      hoje: dataISO(hoje),
      mesAtual: rotuloMes(chaveMes(hoje.ano, hoje.mes)),
      // Primeiros passos do teste: alunos ativos e a primeira baixa.
      passos: {
        meta: META_ALUNOS,
        alunos: alunos.filter((al) => al.status === 'ativo').length,
        baixa: pags.some((g) => g.status === 'confirmado') || pacs.length > 0,
      },
      resumo,
      financeiro: {
        meses: serieMensal(recebimentos, hoje, 12, mesesFuturos(todos, hoje)).map((m) =>
          // Mês que ainda não chegou: o previsto vem do cadastro dos alunos.
          m.futuro ? { ...m, ...projecaoDoMes(alunos, pagsPorAluno, pausPorAluno, m.mes) } : m
        ),
        atual: 11, // posição do mês atual na lista acima
        ...posicao,
        temPacote: saida.some((x) => x.modo === 'pacote'),
        // Separação presencial x online, mês a mês (só quando há aluno online).
        porModalidade: saida.some((x) => x.modalidade === 'online')
          ? Object.fromEntries(['presencial', 'online'].map((mod) => {
              const ids = new Set(alunos.filter((al) => modalidadeDo(al) === mod).map((al) => al.id));
              const dela = (lista) => lista.filter((x) => ids.has(x.aluno_id));
              const meses = serieMensal([...dela(todos), ...pacotesComoRecebimentos(dela(pacs))], hoje, 12, mesesFuturos(todos, hoje)).map((m) =>
                m.futuro ? { ...m, ...projecaoDoMes(alunos.filter((al) => ids.has(al.id)), pagsPorAluno, pausPorAluno, m.mes) } : m
              );
              const doGrupo = saida.filter((x) => x.modalidade === mod);
              return [mod, {
                meses: meses.map((m) => ({ recebido: m.recebido, previsto: m.previsto, recebidoDoMes: m.recebidoDoMes, futuro: !!m.futuro })),
                ativos: doGrupo.filter((x) => x.status === 'ativo' && !x.emPausa).length,
                inadimplentes: doGrupo.filter((x) => x.filtro === 'atrasado').length,
              }];
            }))
          : null,
        alunos: {
          ativos: saida.filter((x) => x.status === 'ativo' && !x.emPausa).length,
          pausados: saida.filter((x) => x.status === 'ativo' && x.emPausa).length,
          inadimplentes: saida.filter((x) => x.filtro === 'atrasado').length,
          inativos: saida.filter((x) => x.status === 'inativo').length,
        },
      },
      alunos: saida,
      agenda: configAgenda ? montarAgenda(configAgenda, saida.filter((x) => x.modalidade === 'presencial')) : null,
      frases: frases.map((f) => ({ id: f.id, texto: f.texto, ativa: !!f.ativa, origem: f.origem })),
      propostas: propostas.map((x) => propostaParaPainel(x, dataISO(hoje))),
    });
  }

  // --- Foto do personal ---
  if (a === 'foto' && !b && metodo === 'PUT') {
    const p = await personalLogado(request, db);
    const d = await corpo(request);
    const foto = String(d.foto || '');
    if (!foto.startsWith('data:image/jpeg;base64,') || foto.length > 600000) throw new Falha('Não consegui usar essa foto. Tente outra.');
    await db.prepare('UPDATE personais SET foto = ? WHERE id = ?').bind(foto, p.id).run();
    return json({ ok: true });
  }

  if (a === 'foto' && b && metodo === 'GET') {
    const p = await db.prepare('SELECT foto FROM personais WHERE slug = ?').bind(String(b).toLowerCase()).first();
    if (!p || !p.foto) return new Response('Sem foto', { status: 404 });
    const binario = atob(p.foto.split(',')[1]);
    const bytes = new Uint8Array(binario.length);
    for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
    return new Response(bytes, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=300' } });
  }

  // --- Alunos (ações do personal) ---
  if (a === 'alunos' && !b && metodo === 'POST') {
    const p = await personalLogado(request, db);
    const d = await corpo(request);
    const nome = texto(d.nome, 2, 60, 'nome');
    const whats = normalizarWhats(d.whatsapp);
    await semDuplicado(db, p.id, whats);
    const { modo, valor, pacoteAulas, dia } = lerCobranca(d);
    const hoje = hojeBR();
    const mesCadastro = chaveMes(hoje.ano, hoje.mes);
    const dataInicio = d.dataInicio ? dataValida(d.dataInicio, 'data de início') : null;
    if (dataInicio && dataInicio > dataISO(hoje)) throw new Falha('A data de início não pode ser no futuro.');
    const mesInicio = dataInicio ? dataInicio.slice(0, 7) : null;
    const mesControle = d.primeiroMes === 'proximo' && modo === 'mensal' ? somaMes(mesCadastro, 1) : mesCadastro;
    const total = await db.prepare('SELECT COUNT(*) AS n FROM alunos WHERE personal_id = ?').bind(p.id).first();
    if (total.n >= 500) throw new Falha('Você chegou ao limite de 500 alunos.');
    const base = mesesBase(mesInicio, mesCadastro, mesControle, 0);
    const modalidade = lerModalidade(d, p);
    const nascimento = lerNascimento(d.nascimento);
    const r = await db
      .prepare(
        'INSERT INTO alunos (personal_id, token, nome, whatsapp, mes_inicio, data_inicio, meses_pausa, base_meses, seq_base, mes_cadastro, mes_controle, status, valor, dia_venc, modo, pacote_aulas, criado_em, modalidade, nascimento) ' +
          "VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, 'ativo', ?, ?, ?, ?, ?, ?, ?)"
      )
      .bind(p.id, aleatorio(12), nome, whats, mesInicio, dataInicio, base, base, mesCadastro, mesControle, valor, dia, modo, pacoteAulas, new Date().toISOString(), modalidade, nascimento)
      .run();
    const id = r.meta.last_row_id;
    if (modo === 'pacote' && d.pacotePago) await db.batch(comandosPacote(db, id, pacoteAulas, valor, dataISO(hoje)));
    // Cadastro feito a partir de uma proposta aceita: a proposta passa a ser deste aluno.
    if (d.propostaId) {
      await db.prepare('UPDATE propostas SET aluno_id = ? WHERE id = ? AND personal_id = ? AND aluno_id IS NULL').bind(id, Number(d.propostaId), p.id).run();
    }
    return json({ ok: true, id });
  }

  if (a === 'alunos' && b) {
    const p = await personalLogado(request, db);
    const aluno = await alunoDoPersonal(db, p, b);
    const d4 = partes[3];
    const hoje = hojeBR();
    const mesAtual = chaveMes(hoje.ano, hoje.mes);

    // Editar o cadastro (ou confirmar um aluno que veio pelo convite).
    if (!c && metodo === 'PUT') {
      const d = await corpo(request);
      const nome = d.nome == null ? aluno.nome : texto(d.nome, 2, 60, 'nome');
      const whats = d.whatsapp == null ? aluno.whatsapp : normalizarWhats(d.whatsapp);
      if (whats !== aluno.whatsapp) await semDuplicado(db, p.id, whats, aluno.id);
      const { modo, valor, pacoteAulas, dia } = lerCobranca(d, aluno);
      const status = d.status === 'inativo' ? 'inativo' : 'ativo';
      const modalidade = lerModalidade(d, p, aluno);
      const nascimento = d.nascimento === undefined ? aluno.nascimento : lerNascimento(d.nascimento);
      let dataInicio = aluno.data_inicio;
      if (d.dataInicio !== undefined) dataInicio = d.dataInicio ? dataValida(d.dataInicio, 'data de início') : null;
      if (dataInicio && dataInicio > dataISO(hoje)) throw new Falha('A data de início não pode ser no futuro.');
      const mesInicio = dataInicio ? dataInicio.slice(0, 7) : aluno.mes_inicio;

      let mesControle = aluno.mes_controle;
      let base = aluno.base_meses;
      let seqBase = aluno.seq_base;
      let gerarDesde = aluno.gerar_desde;
      if (aluno.status === 'novo' || !mesControle) {
        mesControle = d.primeiroMes === 'proximo' && modo === 'mensal' ? somaMes(mesAtual, 1) : mesAtual;
        base = mesesBase(mesInicio, aluno.mes_cadastro, mesControle, aluno.meses_pausa);
        seqBase = aluno.meses_pausa > 0 ? 0 : base;
      }
      if (mesInicio) {
        // Com data de início, os meses de treino saem da própria data.
        base = mesesBase(mesInicio, aluno.mes_cadastro, mesControle, aluno.meses_pausa);
        seqBase = aluno.meses_pausa > 0 ? 0 : base;
      } else if (d.baseMeses != null) {
        const informada = inteiro(d.baseMeses, 0, 600, 'meses de treino');
        if (informada !== base) {
          base = informada;
          seqBase = aluno.meses_pausa > 0 ? 0 : informada;
        }
      }
      if (aluno.status === 'inativo' && status === 'ativo') gerarDesde = mesAtual; // não cobra o período inativo
      // Voltando de pacote para mensalidade: as mensalidades recomeçam no mês atual, sem cobrar o período de pacote.
      if (aluno.modo === 'pacote' && modo === 'mensal' && aluno.status !== 'novo') gerarDesde = mesAtual;
      const emPrazo = modo === 'mensal'
        ? (await db.prepare("SELECT mes FROM pagamentos WHERE aluno_id = ? AND status = 'aberto' AND vencimento >= ?").bind(aluno.id, dataISO(hoje)).all()).results || []
        : [];

      await db.batch([
        db
          .prepare(
            'UPDATE alunos SET nome = ?, whatsapp = ?, data_inicio = ?, mes_inicio = ?, valor = ?, dia_venc = ?, base_meses = ?, seq_base = ?, mes_controle = ?, gerar_desde = ?, status = ?, modo = ?, pacote_aulas = ?, modalidade = ?, nascimento = ? WHERE id = ?'
          )
          .bind(nome, whats, dataInicio, mesInicio, valor, dia, base, seqBase, mesControle, gerarDesde, status, modo, pacoteAulas, modalidade, nascimento, aluno.id),
        // Mensalidades ainda dentro do prazo acompanham o novo valor e o novo dia
        // (29, 30 e 31 vencem no último dia dos meses mais curtos).
        ...(modo === 'mensal'
          ? emPrazo.map((m) =>
              db.prepare('UPDATE pagamentos SET valor_previsto = ?, vencimento = ? WHERE aluno_id = ? AND mes = ?').bind(valor, vencimentoDe(m.mes, dia), aluno.id, m.mes))
          : []),
        // Passando para pacote: a mensalidade deste mês ainda em aberto deixa de ser cobrada.
        ...(modo === 'pacote' && aluno.modo !== 'pacote'
          ? [db.prepare("UPDATE pagamentos SET status = 'dispensado' WHERE aluno_id = ? AND status = 'aberto' AND mes >= ?").bind(aluno.id, mesAtual)]
          : []),
        ...(modo === 'pacote' && d.pacotePago ? comandosPacote(db, aluno.id, pacoteAulas, valor, dataISO(hoje)) : []),
        // Aluno inativo ou que passou a treinar online libera os horários dele na agenda.
        ...(status === 'inativo' || modalidade === 'online' ? [db.prepare('DELETE FROM horarios WHERE aluno_id = ?').bind(aluno.id)] : []),
      ]);
      return json({ ok: true });
    }

    // Horários fixos do aluno na semana. Só confere vaga nos horários novos.
    if (c === 'horarios' && !d4 && metodo === 'PUT') {
      const d = await corpo(request);
      if (aluno.status === 'inativo') throw new Falha('Aluno inativo não ocupa horário. Reative o cadastro antes.');
      if (modalidadeDo(aluno) === 'online') throw new Falha('Aluno online não tem horário na agenda.');
      await db.batch(await comandosHorarios(db, p, aluno, d.horarios));
      return json({ ok: true });
    }

    if (!c && metodo === 'DELETE') {
      await db.batch([
        db.prepare('DELETE FROM pagamentos WHERE aluno_id = ?').bind(aluno.id),
        db.prepare('DELETE FROM pausas WHERE aluno_id = ?').bind(aluno.id),
        db.prepare('DELETE FROM pacotes WHERE aluno_id = ?').bind(aluno.id),
        db.prepare('DELETE FROM aulas WHERE aluno_id = ?').bind(aluno.id),
        db.prepare('DELETE FROM comprovantes WHERE aluno_id = ?').bind(aluno.id),
        db.prepare('DELETE FROM pagadores WHERE aluno_id = ?').bind(aluno.id),
        db.prepare('DELETE FROM horarios WHERE aluno_id = ?').bind(aluno.id),
        // A proposta continua na lista do personal (com o aceite, se houve), só deixa de apontar para o aluno.
        db.prepare('UPDATE propostas SET aluno_id = NULL WHERE aluno_id = ?').bind(aluno.id),
        db.prepare('DELETE FROM alunos WHERE id = ?').bind(aluno.id),
      ]);
      return json({ ok: true });
    }

    // O aluno retirou a autorização de saúde: apaga as respostas de saúde da anamnese.
    if (c === 'saude' && !d4 && metodo === 'DELETE') {
      if (!lerAnamnese(aluno.anamnese)?.saude) throw new Falha('Este aluno não tem respostas de saúde guardadas.');
      await db.prepare('UPDATE alunos SET anamnese = ? WHERE id = ?').bind(retirarSaude(aluno.anamnese), aluno.id).run();
      return json({ ok: true });
    }

    // Histórico de mensalidades do aluno.
    if (c === 'mensalidades' && !d4 && metodo === 'GET') {
      const { pagamentos } = await estadoDoAluno(db, aluno, hoje);
      const pacotes = (await db.prepare('SELECT id, aulas, valor, recebido_em FROM pacotes WHERE aluno_id = ? ORDER BY recebido_em DESC, id DESC').bind(aluno.id).all()).results || [];
      const aulas = (await db.prepare('SELECT id, data FROM aulas WHERE aluno_id = ? ORDER BY data DESC, id DESC LIMIT 200').bind(aluno.id).all()).results || [];
      return json({
        mensalidades: pagamentos.sort((x, y) => (x.mes < y.mes ? 1 : -1)).map((m) => mensalidadeParaPainel(m, hoje)),
        pacotes: pacotes.map((k) => ({ id: k.id, aulas: k.aulas, valor: k.valor, recebidoEm: k.recebido_em })),
        aulas: aulas.map((u) => ({ id: u.id, data: u.data })),
        anamnese: itensDaAnamnese(aluno.anamnese, 'você'),
      });
    }

    // Aulas dadas (aluno de pacote): registrar e apagar.
    if (c === 'aulas') {
      if (metodo === 'POST' && !d4) {
        const d = await corpo(request);
        const data = d.data ? dataValida(d.data, 'data da aula') : dataISO(hoje);
        if (data > dataISO(hoje)) throw new Falha('A data da aula não pode ser no futuro.');
        const r = await db.prepare('INSERT INTO aulas (aluno_id, data, criado_em) VALUES (?, ?, ?)').bind(aluno.id, data, new Date().toISOString()).run();
        return json({ ok: true, id: r.meta.last_row_id });
      }
      if (metodo === 'DELETE' && d4) {
        await db.prepare('DELETE FROM aulas WHERE id = ? AND aluno_id = ?').bind(Number(d4), aluno.id).run();
        return json({ ok: true });
      }
    }

    // Pacotes pagos: registrar, corrigir e apagar.
    if (c === 'pacotes') {
      if ((metodo === 'POST' && !d4) || (metodo === 'PUT' && d4)) {
        const d = await corpo(request);
        const aulas = inteiro(d.aulas, 1, 200, 'aulas no pacote');
        const valor = inteiro(d.valor, 1, 10000000, 'valor recebido');
        const data = d.data ? dataValida(d.data, 'data do recebimento') : dataISO(hoje);
        if (data > dataISO(hoje)) throw new Falha('A data do recebimento não pode ser no futuro.');
        if (metodo === 'POST') await db.batch(comandosPacote(db, aluno.id, aulas, valor, data));
        else await db.prepare('UPDATE pacotes SET aulas = ?, valor = ?, recebido_em = ? WHERE id = ? AND aluno_id = ?').bind(aulas, valor, data, Number(d4), aluno.id).run();
        return json({ ok: true });
      }
      if (metodo === 'DELETE' && d4) {
        await db.batch([
          db.prepare('DELETE FROM pacotes WHERE id = ? AND aluno_id = ?').bind(Number(d4), aluno.id),
          db.prepare('DELETE FROM comprovantes WHERE pacote_id = ? AND aluno_id = ?').bind(Number(d4), aluno.id),
        ]);
        return json({ ok: true });
      }
    }

    // Marcar como paga, corrigir, reabrir ou dispensar uma mensalidade.
    if (c === 'mensalidades' && d4 && metodo === 'POST') {
      const mes = String(d4);
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes) || mes < '2000-01' || mes > somaMes(mesAtual, 12)) throw new Falha('Mês inválido.');
      const d = await corpo(request);
      const atual = await db.prepare('SELECT * FROM pagamentos WHERE aluno_id = ? AND mes = ?').bind(aluno.id, mes).first();
      const previsto = atual?.valor_previsto ?? aluno.valor ?? 0;

      if (d.acao === 'pagar') {
        const data = d.data ? dataValida(d.data, 'data do recebimento') : dataISO(hoje);
        if (data > dataISO(hoje)) throw new Falha('A data do recebimento não pode ser no futuro.');
        const valor = d.valor == null ? previsto : inteiro(d.valor, 1, 10000000, 'valor recebido');
        if (!(valor > 0)) throw new Falha('Informe o valor recebido.');
        // Lançamento de vários meses: mês que já estava pago fica como está (corrigir é pelo "Corrigir").
        if (d.seNaoPago && atual?.status === 'confirmado') return json({ ok: true, jaPago: true });
        await comandoPagar(db, aluno, atual, mes, valor, data).run();
        return json({ ok: true });
      }
      if (!atual) throw new Falha('Mensalidade não encontrada.', 404);
      if (d.acao === 'reabrir' && mes > mesAtual) {
        // Desfazer um pagamento adiantado: o mês volta a não existir até chegar a vez dele.
        await db.batch([
          db.prepare('DELETE FROM pagamentos WHERE aluno_id = ? AND mes = ?').bind(aluno.id, mes),
          db.prepare('DELETE FROM comprovantes WHERE aluno_id = ? AND mes = ?').bind(aluno.id, mes),
        ]);
        return json({ ok: true });
      }
      if (d.acao === 'reabrir' || d.acao === 'dispensar') {
        // O comprovante usado na baixa desfeita volta a poder ser lançado.
        // "Voltar a cobrar" um mês em pausa: o mês passa a ser cobrado mesmo com a pausa (não volta sozinho para "pausa").
        const cobrarNaPausa = d.acao === 'reabrir' && atual.status === 'pausa' ? 1 : null;
        await db.batch([
          db
            .prepare('UPDATE pagamentos SET status = ?, recebido_em = NULL, valor_recebido = NULL, confirmado_em = NULL, cobrar_na_pausa = ? WHERE aluno_id = ? AND mes = ?')
            .bind(d.acao === 'reabrir' ? 'aberto' : 'dispensado', cobrarNaPausa, aluno.id, mes),
          db.prepare('DELETE FROM comprovantes WHERE aluno_id = ? AND mes = ?').bind(aluno.id, mes),
        ]);
        return json({ ok: true });
      }
      throw new Falha('Ação desconhecida.');
    }

    // Pausas nos treinos.
    if (c === 'pausas') {
      if (metodo === 'DELETE' && d4) {
        await db.prepare('DELETE FROM pausas WHERE id = ? AND aluno_id = ?').bind(Number(d4), aluno.id).run();
      } else if (metodo === 'POST' || (metodo === 'PUT' && d4)) {
        const d = await corpo(request);
        const inicio = dataValida(d.inicio, 'início da pausa');
        const fim = d.fim ? dataValida(d.fim, 'fim da pausa') : null;
        if (fim && fim < inicio) throw new Falha('O fim da pausa não pode ser antes do início.');
        const outras = (await pausasDe(db, aluno.id)).filter((x) => x.id !== Number(d4 || 0));
        if (outras.some((x) => x.inicio <= (fim || '9999-12-31') && (x.fim || '9999-12-31') >= inicio)) {
          throw new Falha('Já existe uma pausa nesse período.');
        }
        if (metodo === 'POST') {
          await db.prepare('INSERT INTO pausas (aluno_id, inicio, fim, cobrar) VALUES (?, ?, ?, ?)').bind(aluno.id, inicio, fim, d.cobrar ? 1 : 0).run();
        } else {
          await db.prepare('UPDATE pausas SET inicio = ?, fim = ?, cobrar = ? WHERE id = ? AND aluno_id = ?').bind(inicio, fim, d.cobrar ? 1 : 0, Number(d4), aluno.id).run();
        }
      } else throw new Falha('Caminho não encontrado.', 404);
      await estadoDoAluno(db, aluno, hoje); // acerta as mensalidades que caem na pausa
      return json({ ok: true });
    }

    if (c === 'lembrado' && metodo === 'POST') {
      await db.prepare('UPDATE alunos SET lembrado_em = ? WHERE id = ?').bind(dataHoje(), aluno.id).run();
      return json({ ok: true });
    }
  }

  // --- Comprovantes: baixa a partir do comprovante lido no celular do personal ---
  // A imagem ou o PDF nunca chegam aqui: o celular lê e manda só os dados do pagamento.
  if (a === 'comprovantes') {
    const p = await personalLogado(request, db);

    // Quem já pagou por algum aluno ("Maria paga pelo Lucas").
    if (!b && metodo === 'GET') {
      const r = await db
        .prepare('SELECT g.nome, g.aluno_id FROM pagadores g JOIN alunos al ON al.id = g.aluno_id WHERE g.personal_id = ? AND al.personal_id = ?')
        .bind(p.id, p.id)
        .all();
      return json({ pagadores: (r.results || []).map((x) => ({ nome: x.nome, alunoId: x.aluno_id })) });
    }

    // Este comprovante já deu baixa?
    if (b === 'verificar' && metodo === 'POST') {
      const chave = lerChave((await corpo(request)).chave);
      if (!chave) throw new Falha('Comprovante inválido.');
      return json({ duplicado: await comprovanteUsado(db, p.id, chave.hash) });
    }

    // Dá a baixa: mensalidade do mês escolhido ou pacote de aulas, mais o registro do comprovante.
    if (!b && metodo === 'POST') {
      const d = await corpo(request);
      const aluno = await alunoDoPersonal(db, p, d.alunoId);
      if (aluno.status === 'novo') throw new Falha('Confirme o cadastro deste aluno antes de dar baixa.');
      const hoje = hojeBR();
      const valor = inteiro(d.valor, 1, 10000000, 'valor recebido');
      const data = dataValida(d.data, 'data do pagamento');
      if (data > dataISO(hoje)) throw new Falha('A data do pagamento não pode ser no futuro.');
      const chave = d.chave == null ? null : lerChave(d.chave);
      if (d.chave != null && !chave) throw new Falha('Comprovante inválido.');
      const pagador = d.lembrarPagador ? texto(d.lembrarPagador, 2, 80, 'nome de quem pagou') : null;
      const agora = new Date().toISOString();
      const comandos = [];
      let mes = null;
      let referente;

      if (aluno.modo === 'pacote') {
        if (!(aluno.pacote_aulas > 0)) throw new Falha('Defina as aulas do pacote deste aluno antes de dar baixa.');
        comandos.push(...comandosPacote(db, aluno.id, aluno.pacote_aulas, valor, data));
        referente = `pacote de ${aluno.pacote_aulas} aulas`;
      } else {
        mes = String(d.mes || '');
        const mesAtual = chaveMes(hoje.ano, hoje.mes);
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes) || mes < '2000-01' || mes > somaMes(mesAtual, 12)) throw new Falha('Escolha o mês deste pagamento.');
        const atual = await db.prepare('SELECT * FROM pagamentos WHERE aluno_id = ? AND mes = ?').bind(aluno.id, mes).first();
        if (atual?.status === 'confirmado') {
          const rotulo = rotuloMes(mes);
          throw new Falha(`${rotulo.charAt(0).toUpperCase() + rotulo.slice(1)} de ${primeiroNome(aluno.nome)} já está pago. Escolha outro mês.`, 409);
        }
        comandos.push(comandoPagar(db, aluno, atual, mes, valor, data));
        referente = rotuloMes(mes);
      }

      if (chave) {
        comandos.push(
          db
            .prepare(
              'INSERT INTO comprovantes (personal_id, aluno_id, hash, tipo, mes, pacote_id, valor, recebido_em, criado_em) VALUES (?, ?, ?, ?, ?, ' +
                (mes ? 'NULL' : '(SELECT MAX(id) FROM pacotes WHERE aluno_id = ?)') + ', ?, ?, ?)'
            )
            .bind(...[p.id, aluno.id, chave.hash, chave.tipo, mes, ...(mes ? [] : [aluno.id]), valor, data, agora])
        );
      }
      const nomeNormalizado = pagador ? normalizarNome(pagador) : '';
      if (nomeNormalizado) {
        comandos.push(
          db
            .prepare('INSERT INTO pagadores (personal_id, nome_normalizado, nome, aluno_id, criado_em) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING')
            .bind(p.id, nomeNormalizado, pagador, aluno.id, agora)
        );
      }

      try {
        await db.batch(comandos); // tudo ou nada: se o comprovante já foi usado, a baixa também não entra
      } catch (e) {
        if (chave?.tipo === 'e2e' && /UNIQUE/i.test(String(e?.message))) {
          const duplicado = await comprovanteUsado(db, p.id, chave.hash);
          throw new Falha('Este comprovante já foi lançado' + (duplicado ? ` para ${duplicado.alunoNome}.` : '.'), 409, { duplicado });
        }
        throw e;
      }
      return json({ ok: true, aluno: aluno.nome, referente });
    }
  }

  // --- Propostas (ações do personal) ---
  if (a === 'propostas') {
    const p = await personalLogado(request, db);
    if (!b && metodo === 'POST') {
      const d = await corpo(request);
      const modelo = lerModelo(p.proposta);
      const modalidade = d.modalidade === 'online' ? 'online' : 'presencial';
      const falta = faltaNoModelo(modelo, modalidade);
      if (falta) {
        throw new Falha(falta === 'dados' ? 'Preencha o modelo da proposta antes de enviar.' : `Cadastre ao menos um valor ${modalidade === 'online' ? 'do online' : 'do presencial'} no modelo da proposta.`, 409, { codigo: 'modelo_incompleto' });
      }
      let aluno = null;
      if (d.alunoId) aluno = await alunoDoPersonal(db, p, d.alunoId);
      const nome = aluno ? aluno.nome : texto(d.nome, 2, 60, 'nome');
      const whatsapp = aluno ? aluno.whatsapp : String(d.whatsapp || '').trim() ? normalizarWhats(d.whatsapp) : null;
      let destaque = null;
      if (d.destaque != null && d.destaque !== '') destaque = inteiro(d.destaque, 0, modelo[modalidade].precos.length - 1, 'plano em destaque');
      const dia = d.diaVenc ? inteiro(d.diaVenc, 1, 31, 'dia do vencimento') : null;
      const observacao = String(d.observacao || '').trim().slice(0, 400);
      const total = await db.prepare('SELECT COUNT(*) AS n FROM propostas WHERE personal_id = ?').bind(p.id).first();
      if (total.n >= 2000) throw new Falha('Você chegou ao limite de propostas. Apague as antigas para enviar novas.');
      const hoje = dataISO(hojeBR());
      const validaAte = somarDias(hoje, modelo.condicoes.validade);
      const conteudo = montarProposta({ personal: p, modelo, modalidade, para: nome, destaque, dia, observacao, hoje, validaAte });
      const token = aleatorio(12);
      const r = await db
        .prepare('INSERT INTO propostas (personal_id, token, aluno_id, nome, whatsapp, modalidade, conteudo, criado_em, valida_ate) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(p.id, token, aluno?.id ?? null, nome, whatsapp, modalidade, JSON.stringify(conteudo), new Date().toISOString(), validaAte)
        .run();
      return json({ id: r.meta.last_row_id, token });
    }
    if (b && !c && metodo === 'DELETE') {
      await db.prepare('DELETE FROM propostas WHERE id = ? AND personal_id = ?').bind(Number(b), p.id).run();
      return json({ ok: true });
    }
    // O aluno retirou a autorização de uso de imagem dada no aceite.
    if (b && c === 'imagem' && metodo === 'DELETE') {
      const r = await db
        .prepare('UPDATE propostas SET aceite_imagem = 0, imagem_retirada_em = ? WHERE id = ? AND personal_id = ? AND aceite_imagem = 1')
        .bind(new Date().toISOString(), Number(b), p.id)
        .run();
      if (!r.meta.changes) throw new Falha('Esta proposta não tem autorização de imagem para retirar.');
      return json({ ok: true });
    }
  }

  // --- Proposta (pública): o aluno vê e aceita pelo link /p/<código> ---
  if (a === 'proposta' && b) {
    const x = await db.prepare('SELECT * FROM propostas WHERE token = ?').bind(String(b)).first();
    if (!x) throw new Falha('Proposta não encontrada. Peça um novo link ao seu personal.', 404);
    const hoje = dataISO(hojeBR());
    const p = await db.prepare('SELECT slug, nome FROM personais WHERE id = ?').bind(x.personal_id).first();

    if (!c && metodo === 'GET') {
      const dono = (await personalDaSessao(request, db)) === x.personal_id;
      // A primeira abertura pelo aluno marca a proposta como vista (o personal conferindo não conta).
      if (!dono && !x.vista_em) await db.prepare('UPDATE propostas SET vista_em = ? WHERE id = ? AND vista_em IS NULL').bind(new Date().toISOString(), x.id).run();
      const conteudo = lerModelo(x.conteudo);
      const jaAluno = x.aluno_id
        ? true
        : x.whatsapp
          ? !!(await db.prepare('SELECT id FROM alunos WHERE personal_id = ? AND whatsapp = ?').bind(x.personal_id, x.whatsapp).first())
          : false;
      return json({
        proposta: conteudo,
        situacao: situacaoProposta(x, hoje),
        dono,
        aceite: x.aceita_em ? { em: x.aceita_em, nome: x.aceite_nome, cpf: cpfMascarado(x.aceite_cpf), imagem: !!x.aceite_imagem } : null,
        // Depois do aceite, quem ainda não é aluno segue para o cadastro com os dados já preenchidos.
        cadastro: jaAluno || !p ? null : { slug: p.slug, nome: x.aceite_nome || x.nome, whatsapp: x.whatsapp, modalidade: x.modalidade, dia: conteudo?.pagamento?.dia || null },
      });
    }

    if (c === 'aceite' && metodo === 'POST') {
      if (x.aceita_em) throw new Falha('Esta proposta já foi aceita.', 409);
      if (x.valida_ate < hoje) throw new Falha(`Esta proposta venceu. Peça uma nova a ${p?.nome?.trim() || 'seu personal'}.`, 410);
      const d = await corpo(request);
      const nome = String(d.nome || '').replace(/\s+/g, ' ').trim();
      if (nome.length < 5 || nome.length > 80 || nome.split(' ').length < 2) throw new Falha('Escreva seu nome completo.');
      if (!cpfValido(d.cpf)) throw new Falha('Confira o CPF.');
      if (d.aceite !== true) throw new Falha('Marque que leu e aceita a proposta.');
      const cpf = String(d.cpf).replace(/\D/g, '');
      const r = await db
        .prepare('UPDATE propostas SET aceita_em = ?, aceite_nome = ?, aceite_cpf = ?, aceite_imagem = ?, aceite_ip = ?, aceite_agente = ? WHERE id = ? AND aceita_em IS NULL')
        .bind(new Date().toISOString(), nome, cpf, d.imagem ? 1 : 0, request.headers.get('cf-connecting-ip') || null, (request.headers.get('user-agent') || '').slice(0, 200) || null, x.id)
        .run();
      if (!r.meta?.changes) throw new Falha('Esta proposta já foi aceita.', 409);
      return json({ ok: true });
    }
  }

  // --- Frases da arte ---
  if (a === 'frases') {
    const p = await personalLogado(request, db);
    if (!b && metodo === 'POST') {
      const d = await corpo(request);
      const t = texto(d.texto, 3, 110, 'frase');
      const origem = d.origem === 'ia' ? 'ia' : 'propria';
      const total = await db.prepare('SELECT COUNT(*) AS n FROM frases WHERE personal_id = ?').bind(p.id).first();
      if (total.n >= 60) throw new Falha('Você chegou ao limite de 60 frases. Apague alguma para adicionar outra.');
      await db.prepare('INSERT INTO frases (personal_id, texto, origem) VALUES (?, ?, ?)').bind(p.id, t, origem).run();
      return json({ ok: true });
    }
    if (b && metodo === 'PUT') {
      const d = await corpo(request);
      await db.prepare('UPDATE frases SET ativa = ? WHERE id = ? AND personal_id = ?').bind(d.ativa ? 1 : 0, Number(b), p.id).run();
      return json({ ok: true });
    }
    if (b && metodo === 'DELETE') {
      await db.prepare('DELETE FROM frases WHERE id = ? AND personal_id = ?').bind(Number(b), p.id).run();
      return json({ ok: true });
    }
  }

  // --- IA: sugestões que o personal aprova antes de usar ---
  if (a === 'ia' && b === 'frases' && metodo === 'POST') {
    const p = await personalLogado(request, db);
    const d = await corpo(request);
    const tom = TONS[d.tom] || TONS[p.tom] || TONS.zoeiro;
    const nome = p.nome.trim();
    const saida = await pedirIA(
      env,
      'Você escreve frases curtas em português do Brasil para alunos de personal trainer postarem nos stories. ' +
        'Responda só com as frases, uma por linha, sem numeração, sem aspas e sem emojis.',
      `Crie 5 frases diferentes, em primeira pessoa (o aluno falando), com no máximo 80 caracteres cada, em tom ${tom}. ` +
        `O personal se chama ${nome} e as frases podem brincar com ele pelo nome. ` +
        'Tema: completar mais um mês de treino. Não fale de dinheiro, pagamento, corpo, peso ou dieta. Nada ofensivo.'
    );
    const frases = saida
      .split('\n')
      .map((l) => l.replace(/^[\s\-*•\d.)]+/, '').replace(/^["“”']+|["“”']+$/g, '').trim())
      .filter((l) => l.length >= 8 && l.length <= 110)
      .slice(0, 5);
    if (!frases.length) throw new Falha('A IA não trouxe frases boas agora. Tente de novo.', 503);
    return json({ frases });
  }

  if (a === 'ia' && b === 'lembrete' && metodo === 'POST') {
    const p = await personalLogado(request, db);
    const d = await corpo(request);
    const aluno = await alunoDoPersonal(db, p, d.alunoId);
    const estado = await estadoDoAluno(db, aluno);
    const ehPacote = aluno.modo === 'pacote';
    const pa = ehPacote ? await pacotesEAulasDe(db, aluno.id) : null;
    const c2 = calcular(aluno, ehPacote ? mesesComAula(pa.aulas, estado.hoje) : estado.pagamentos, estado.hoje, estado.pausas);
    const marco = marcoDe(c2.meses + 1);
    const saldo = ehPacote ? situacaoPacote(aluno, pa.pacotes, pa.aulas, estado.pausas, estado.hoje).saldo : 0;
    const fatos = [
      `Aluno: ${primeiroNome(aluno.nome)}.`,
      `Personal: ${p.nome.trim()}.`,
      `Meses de treino até agora: ${c2.meses}.`,
      ehPacote
        ? `O aluno treina por pacote de ${aluno.pacote_aulas} aulas. ${saldo > 0 ? `Restam ${saldo} aulas no pacote.` : 'As aulas do pacote acabaram.'} O convite é para renovar o pacote.`
        : `Próximo mês a desbloquear: ${c2.nomeAlvo}.`,
      !ehPacote && marco ? `Ao desbloquear, o aluno ganha o selo ${marco}.` : '',
      c2.emPausa || aluno.status === 'inativo' ? 'O aluno está com os treinos pausados; o convite é para voltar, sem pressão.' : '',
    ]
      .filter(Boolean)
      .join(' ');
    const saida = await pedirIA(
      env,
      'Você escreve mensagens curtas de WhatsApp em português do Brasil, em nome de um app de personal trainer. ' +
        'Responda só com a mensagem, sem aspas, sem link e sem explicações.',
      `Escreva uma mensagem de até 2 frases, em tom ${TONS[p.tom] || TONS.zoeiro}, celebrando a jornada do aluno e convidando a ver o cartão dele e ${ehPacote ? 'renovar o pacote de aulas' : 'desbloquear o próximo mês'}. ` +
        'Nunca use as palavras cobrança, dívida, atraso, débito ou vencido. No máximo 1 emoji. Use só estes fatos: ' +
        fatos
    );
    return json({ texto: saida.replace(/^["“”']+|["“”']+$/g, '').slice(0, 400) });
  }

  // --- Convite (público): o aluno se cadastra pelo link do personal ---
  if (a === 'convite' && b) {
    const p = await db.prepare('SELECT * FROM personais WHERE slug = ?').bind(String(b).toLowerCase()).first();
    if (!p) throw new Falha('Convite não encontrado. Confira o link com seu personal.', 404);
    // Com a agenda montada, o horário é obrigatório no cadastro:
    // o aluno novo escolhe entre os livres; quem já treina marca os horários em que treina (qualquer um da grade).
    // Ninguém vê quem ocupa os horários.
    const agendaConvite = agendaAtiva(p);
    // Personal que ainda não decidiu se usa agenda (primeiro acesso): o link espera, para ninguém entrar sem horário.
    // (Quem atende só online não usa agenda, então não espera.)
    const configurando = atendePresencial(p) && p.usa_agenda == null;
    const modalidades = modalidadesDo(p);
    if (configurando && metodo === 'POST') throw new Falha(`${p.nome.trim()} está terminando de configurar a agenda. Tente de novo em breve.`, 423);
    if (metodo === 'GET' && c) throw new Falha('Caminho não encontrado.', 404);
    if (metodo === 'GET' && configurando) return json({ personal: { nome: p.nome, slug: p.slug, temFoto: !!p.foto }, configurando: true });
    if (metodo === 'GET') {
      return json({
        personal: { nome: p.nome, slug: p.slug, temFoto: !!p.foto },
        anamnese: p.anamnese_ativa !== 0 ? ANAMNESE : [],
        modalidades, // "ambos": o aluno diz se o treino é presencial ou online
        agenda: agendaConvite
          ? { duracao: agendaConvite.duracao, livres: livresDaAgenda(agendaConvite, await ocupantes(db, p.id)), grade: horariosDaGrade(agendaConvite) }
          : null,
      });
    }
    // Primeira etapa do cadastro: confere o WhatsApp antes da anamnese, para o aluno não descobrir o erro só no fim.
    if (c === 'verificar' && metodo === 'POST') {
      const whats = normalizarWhats((await corpo(request)).whatsapp);
      const repetido = await db.prepare('SELECT id FROM alunos WHERE personal_id = ? AND whatsapp = ?').bind(p.id, whats).first();
      if (repetido) throw new Falha(`Este WhatsApp já está cadastrado com ${p.nome.trim()}. Peça o seu link.`, 409);
      return json({ ok: true });
    }
    if (metodo === 'POST' && !c) {
      const d = await corpo(request);
      const nome = texto(d.nome, 2, 60, 'nome');
      const whats = normalizarWhats(d.whatsapp);
      const repetido = await db.prepare('SELECT id FROM alunos WHERE personal_id = ? AND whatsapp = ?').bind(p.id, whats).first();
      if (repetido) throw new Falha(`Este WhatsApp já está cadastrado com ${p.nome.trim()}. Peça o seu link.`, 409);
      if (!d.aceite) throw new Falha('É preciso aceitar o compartilhamento dos dados para continuar.');
      // "tipo" vem da página atual; quem abriu a página antes desta versão não manda e segue sem horário.
      const tipo = d.tipo === 'novo' || d.tipo === 'ja_treina' ? d.tipo : null;
      let modalidade = modalidades === 'ambos' ? (d.modalidade === 'online' || d.modalidade === 'presencial' ? d.modalidade : null) : modalidades;
      if (!modalidade) {
        if (tipo) throw new Falha('Conte se o seu treino é presencial ou online.');
        modalidade = 'presencial'; // página aberta antes desta versão
      }
      // Online não tem horário de treino com o personal.
      const pedidos = modalidade === 'presencial' && Array.isArray(d.horarios) ? d.horarios : [];
      if (agendaConvite && tipo && modalidade === 'presencial' && !pedidos.length) {
        const semVaga = tipo === 'novo' && !livresDaAgenda(agendaConvite, await ocupantes(db, p.id)).length;
        if (!semVaga) throw new Falha(tipo === 'novo' ? 'Escolha seu horário de treino.' : 'Marque os horários em que você treina.');
      }
      // Anamnese: opcional para quem abriu a página antes desta versão; quando vem, é conferida inteira.
      let anamnese = null;
      if (d.anamnese && p.anamnese_ativa !== 0) {
        try {
          anamnese = JSON.stringify(validarAnamnese(d.anamnese));
        } catch (e) {
          throw new Falha(e.message);
        }
      }
      const h = hojeBR();
      const mesCadastro = chaveMes(h.ano, h.mes);
      let mesInicio = null;
      if (d.mesInicio) {
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(d.mesInicio) || d.mesInicio > mesCadastro || d.mesInicio < '1990-01') {
          throw new Falha('Confira a data de início.');
        }
        mesInicio = d.mesInicio;
      }
      const pausa = d.mesesPausa ? inteiro(d.mesesPausa, 0, 600, 'meses de pausa') : 0;
      const diaAluno = d.diaVenc ? inteiro(d.diaVenc, 1, 31, 'dia do vencimento') : null; // sugestão do aluno; o personal confirma
      const nascimento = lerNascimento(d.nascimento); // opcional: o personal é lembrado no dia
      const total = await db.prepare('SELECT COUNT(*) AS n FROM alunos WHERE personal_id = ?').bind(p.id).first();
      if (total.n >= 500) throw new Falha('Este personal chegou ao limite de alunos. Fale com ele.');
      const base = mesesBase(mesInicio, mesCadastro, mesCadastro, pausa); // o mês do cadastro conta quando for pago
      const token = aleatorio(12);
      // Horários escolhidos no convite: o cadastro novo já guarda a vaga até o personal confirmar ou recusar.
      const horarios = agendaConvite && pedidos.length
        ? await comandosHorarios(db, p, { id: 0, token }, pedidos, { mostrarNomes: false, max: 7, jaTreina: tipo === 'ja_treina' })
        : [];
      // Cadastro aberto pela proposta aceita (/c/<link>?proposta=<código>): a proposta passa a ser deste aluno.
      const vinculo = typeof d.proposta === 'string' && /^[0-9a-f]{24}$/.test(d.proposta)
        ? [db.prepare('UPDATE propostas SET aluno_id = (SELECT id FROM alunos WHERE token = ?) WHERE token = ? AND personal_id = ? AND aluno_id IS NULL').bind(token, d.proposta, p.id)]
        : [];
      await db.batch([
        db
          .prepare(
            'INSERT INTO alunos (personal_id, token, nome, whatsapp, mes_inicio, data_inicio, meses_pausa, base_meses, seq_base, mes_cadastro, status, valor, dia_venc, criado_em, anamnese, ja_treina, modalidade, nascimento) ' +
              "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'novo', ?, ?, ?, ?, ?, ?, ?)"
          )
          .bind(p.id, token, nome, whats, mesInicio, mesInicio ? mesInicio + '-01' : null, pausa, base, pausa > 0 ? 0 : base, mesCadastro, null, diaAluno, new Date().toISOString(), anamnese,
            tipo ? (tipo === 'ja_treina' ? 1 : 0) : null, modalidade, nascimento),
        ...horarios,
        ...vinculo,
      ]);
      return json({ token });
    }
  }

  // --- Página do aluno (pública, pelo link pessoal) ---
  if (a === 'aluno' && b) {
    const aluno = await db.prepare('SELECT * FROM alunos WHERE token = ?').bind(String(b)).first();
    if (!aluno) throw new Falha('Link não encontrado. Peça um novo ao seu personal.', 404);
    const p = await db.prepare('SELECT * FROM personais WHERE id = ?').bind(aluno.personal_id).first();
    const { pagamentos, pausas, hoje } = await estadoDoAluno(db, aluno);
    const ehPacote = aluno.modo === 'pacote';
    const pa = ehPacote ? await pacotesEAulasDe(db, aluno.id) : null;
    const calc = calcular(aluno, ehPacote ? mesesComAula(pa.aulas, hoje) : pagamentos, hoje, pausas);
    const sitPacote = ehPacote ? situacaoPacote(aluno, pa.pacotes, pa.aulas, pausas, hoje) : null;
    if (ehPacote) calc.situacao = sitPacote.situacao === 'informado' ? 'informado' : sitPacote.situacao; // trilha não tem mês pendente
    const daVez = pagamentos.find((m) => m.mes === calc.alvo);
    const valor = ehPacote ? aluno.valor : daVez?.valor_previsto ?? aluno.valor;

    if (!c && metodo === 'GET') {
      const nomeP = p.nome.trim();
      const frases = (await db.prepare('SELECT texto FROM frases WHERE personal_id = ? AND ativa = 1').bind(p.id).all()).results || [];
      const podePagar = aluno.status !== 'novo' && valor > 0 && !!p.pix_chave;
      return json({
        nome: primeiroNome(aluno.nome),
        personal: { nome: nomeP, slug: p.slug, temFoto: !!p.foto },
        status: aluno.status === 'novo' ? 'novo' : calc.emPausa || aluno.status === 'inativo' ? 'pausado' : 'ativo',
        meses: calc.meses,
        sequencia: calc.sequencia,
        selo: calc.selo,
        situacao: calc.situacao,
        nomeAlvo: calc.nomeAlvo,
        fases: fases(calc.meses, calc.situacao, calc.nomeAlvo),
        valor,
        modo: ehPacote ? 'pacote' : 'mensal',
        ...(ehPacote && { saldo: sitPacote.saldo, pacoteAulas: aluno.pacote_aulas, pacoteInformado: !!aluno.pacote_informado_em }),
        pix: podePagar
          ? gerarPix({
              chave: p.pix_chave,
              nome: p.pix_nome || p.nome,
              cidade: p.pix_cidade,
              centavos: valor,
              txid: 'RENOVA' + aluno.id + (ehPacote ? 'P' + String(pa.pacotes.length + 1) : 'M' + calc.alvo.replace('-', '')),
            })
          : null,
        frases: frases.map((f) => f.texto.replaceAll('{personal}', nomeP)),
      });
    }

    // O aluno avisa que pagou. Quem confirma o recebimento é sempre o personal.
    if (c === 'paguei' && metodo === 'POST') {
      if (aluno.status === 'novo') throw new Falha('Seu cadastro ainda está aguardando a confirmação do personal.');
      const agora = new Date().toISOString();
      if (ehPacote) {
        await db.prepare('UPDATE alunos SET pacote_informado_em = ? WHERE id = ?').bind(agora, aluno.id).run();
        return json({ ok: true });
      }
      await db
        .prepare(
          "INSERT INTO pagamentos (aluno_id, mes, status, valor_previsto, vencimento, informado_em) VALUES (?, ?, 'informado', ?, ?, ?) " +
            "ON CONFLICT (aluno_id, mes) DO UPDATE SET status = 'informado', informado_em = excluded.informado_em WHERE pagamentos.status = 'aberto'"
        )
        .bind(aluno.id, calc.alvo, valor, calc.vencimento, agora)
        .run();
      return json({ ok: true });
    }
  }

  throw new Falha('Caminho não encontrado.', 404);
}

// ---------- Assinatura do personal (Mercado Pago) ----------
// Status de um pagamento: aguardando (checkout aberto, nada pago ainda), pendente, aprovado, recusado,
// cancelado, reembolsado e divergente (valor diferente do cobrado: não libera e fica para a administração conferir).

const DIA_MS = 24 * 3600 * 1000;
const agoraISO = () => new Date().toISOString();

function pagamentoPublico(g) {
  return {
    id: g.id,
    plano: g.plano,
    metodo: g.metodo,
    valor: g.valor,
    valorPago: g.valor_pago,
    parcelas: g.parcelas,
    status: g.status,
    criadoEm: g.criado_em,
    aprovadoEm: g.aprovado_em,
    observacao: g.observacao,
    mpPagamento: g.mp_pagamento,
    ...(g.nome && { personal: { id: g.personal_id, nome: g.nome, email: g.email } }),
    ...(g.conta_excluida && { personal: { id: g.personal_id, nome: 'Conta excluída', email: '', excluida: true } }),
  };
}

// Estende o acesso uma única vez por pagamento aprovado, mesmo que o aviso chegue repetido.
async function liberarPagamento(db, registro) {
  const marcado = await db
    .prepare('UPDATE assinatura_pagamentos SET aplicado = 1, aprovado_em = COALESCE(aprovado_em, ?) WHERE id = ? AND aplicado = 0')
    .bind(agoraISO(), registro.id)
    .run();
  if (!marcado.meta?.changes) return false;
  const p = await db.prepare('SELECT acesso_ate FROM personais WHERE id = ?').bind(registro.personal_id).first();
  await db
    .prepare('UPDATE personais SET plano = ?, acesso_ate = ? WHERE id = ?')
    .bind(registro.plano, estenderAcesso(p?.acesso_ate, registro.plano), registro.personal_id)
    .run();
  return true;
}

// Estorno (devolução total) ou contestação no cartão de um pagamento que já tinha liberado acesso:
// tira o período que ele somou. Se o acesso ficar vencido, o painel trava. Roda uma vez só por pagamento
// (aplicado: 0 = ainda não liberou, 1 = liberou, 2 = liberou e foi retirado pelo estorno).
// Devolução parcial não chega aqui: o Mercado Pago mantém o pagamento como aprovado.
async function retirarPagamento(db, registro) {
  const meses = MESES_DO_PLANO[registro.plano] || 1;
  const nota = `Estornado em ${new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}: acesso reduzido em ${meses === 1 ? '1 mês' : `${meses} meses`}.`;
  const marcado = await db
    .prepare("UPDATE assinatura_pagamentos SET aplicado = 2, observacao = COALESCE(observacao || ' · ', '') || ? WHERE id = ? AND aplicado = 1")
    .bind(nota, registro.id)
    .run();
  if (!marcado.meta?.changes) return false;
  const p = await db.prepare('SELECT acesso_ate FROM personais WHERE id = ?').bind(registro.personal_id).first();
  if (!p?.acesso_ate) return true; // conta apagada: só fica a anotação no pagamento
  await db.prepare('UPDATE personais SET acesso_ate = ? WHERE id = ?').bind(somarMeses(p.acesso_ate, -meses), registro.personal_id).run();
  return true;
}

// Grava o que o Mercado Pago informou sobre um pagamento e libera o acesso se foi aprovado.
async function registrarPagamentoMP(db, pag) {
  const id = Number(pag?.external_reference);
  if (!Number.isInteger(id) || id <= 0 || !pag.status) return null;
  const registro = await db.prepare('SELECT * FROM assinatura_pagamentos WHERE id = ?').bind(id).first();
  if (!registro || registro.metodo === 'manual') return null;
  let status = statusDoMP(pag.status);
  const base = Math.round(Number(pag.transaction_amount || 0) * 100);
  if (status === 'aprovado' && (pag.currency_id !== 'BRL' || base < registro.valor)) status = 'divergente';
  // Um pagamento aprovado não volta atrás por um aviso atrasado de outra tentativa; só um reembolso dele mesmo muda.
  if (registro.status === 'aprovado' && !(status === 'reembolsado' && String(pag.id) === registro.mp_pagamento)) return registro;
  const pago = Math.round(Number(pag.transaction_details?.total_paid_amount ?? pag.transaction_amount ?? 0) * 100);
  await db
    .prepare('UPDATE assinatura_pagamentos SET status = ?, mp_pagamento = ?, valor_pago = ?, parcelas = ?, atualizado_em = ? WHERE id = ?')
    .bind(status, String(pag.id), pago || null, Number(pag.installments) || 1, agoraISO(), registro.id)
    .run();
  if (status === 'aprovado') await liberarPagamento(db, registro);
  if (status === 'reembolsado') await retirarPagamento(db, registro);
  return { ...registro, status };
}

// Pergunta ao Mercado Pago como está um pagamento (usado na volta ao app e pela administração).
async function conferirNoMP(env, db, registro) {
  if (registro.metodo === 'manual' || !mpConfigurado(env)) return registro;
  const busca = await chamarMP(env, `/v1/payments/search?external_reference=${registro.id}&sort=date_created&criteria=desc&limit=20`);
  const lista = busca.results || [];
  const escolhido = lista.find((x) => x.status === 'approved') || lista[0];
  if (!escolhido) return registro;
  return (await registrarPagamentoMP(db, escolhido)) || registro;
}

// ---------- Renovação automática no cartão ----------
// Status: criada, ativa, pausada (o Mercado Pago parou após falhas), cancelada, recusada (cartão não aceito).

const recorrentePublica = (r) =>
  r && { id: r.id, plano: r.plano, valor: r.valor, status: r.status, proximaCobranca: r.proxima_cobranca, criadoEm: r.criado_em, canceladoEm: r.cancelado_em };

async function recorrenteAtual(db, personalId) {
  return db
    .prepare("SELECT * FROM assinaturas_recorrentes WHERE personal_id = ? AND status IN ('ativa', 'pausada') ORDER BY id DESC LIMIT 1")
    .bind(personalId)
    .first();
}

// Grava uma cobrança da renovação automática (uma vez por pagamento do Mercado Pago) e libera o período pago.
async function registrarCobranca(db, rec, { pagamentoId, statusMP, valorBase, valorPago }) {
  if (!pagamentoId || !statusMP) return null;
  let status = statusDoMP(statusMP);
  if (status === 'aprovado' && Math.round(Number(valorBase || 0) * 100) < rec.valor) status = 'divergente';
  const agora = agoraISO();
  const pago = Math.round(Number(valorPago ?? valorBase ?? 0) * 100) || null;
  await db
    .prepare(
      "INSERT OR IGNORE INTO assinatura_pagamentos (personal_id, plano, metodo, valor, valor_pago, parcelas, status, mp_pagamento, recorrente_id, criado_em, atualizado_em) VALUES (?, ?, 'recorrente', ?, ?, 1, ?, ?, ?, ?, ?)"
    )
    .bind(rec.personal_id, rec.plano, rec.valor, pago, status, String(pagamentoId), rec.id, agora, agora)
    .run();
  const registro = await db.prepare('SELECT * FROM assinatura_pagamentos WHERE mp_pagamento = ? AND recorrente_id IS NOT NULL').bind(String(pagamentoId)).first();
  if (!registro) return null;
  if (registro.status !== status && (registro.status !== 'aprovado' || status === 'reembolsado')) {
    await db.prepare('UPDATE assinatura_pagamentos SET status = ?, valor_pago = COALESCE(?, valor_pago), atualizado_em = ? WHERE id = ?').bind(status, pago, agora, registro.id).run();
  }
  if (status === 'aprovado') await liberarPagamento(db, registro);
  if (status === 'reembolsado') await retirarPagamento(db, registro);
  return { ...registro, status };
}

async function atualizarRecorrente(db, pre) {
  const ref = String(pre?.external_reference || '');
  const rec = await db
    .prepare('SELECT * FROM assinaturas_recorrentes WHERE mp_preapproval = ? OR id = ?')
    .bind(String(pre?.id || '-'), ref.startsWith('rec-') ? Number(ref.slice(4)) : -1)
    .first();
  if (!rec) return null;
  const status = statusRecorrenteDoMP(pre.status);
  await db
    .prepare('UPDATE assinaturas_recorrentes SET mp_preapproval = COALESCE(mp_preapproval, ?), status = ?, proxima_cobranca = ?, atualizado_em = ?, cancelado_em = COALESCE(cancelado_em, ?) WHERE id = ?')
    .bind(String(pre.id), status, pre.next_payment_date || null, agoraISO(), status === 'cancelada' ? agoraISO() : null, rec.id)
    .run();
  return { ...rec, status };
}

// Cobrança vinda do aviso "subscription_authorized_payment".
async function registrarCobrancaAutorizada(db, ap) {
  const rec = await db.prepare('SELECT * FROM assinaturas_recorrentes WHERE mp_preapproval = ?').bind(String(ap?.preapproval_id || '-')).first();
  if (!rec || !ap.payment?.id) return null;
  return registrarCobranca(db, rec, { pagamentoId: ap.payment.id, statusMP: ap.payment.status, valorBase: ap.transaction_amount });
}

// Pagamento comum cujo external_reference é "rec-<id>" (o Mercado Pago repete a referência da assinatura).
async function registrarPagamentoDeRecorrente(db, pag) {
  const ref = String(pag?.external_reference || '');
  if (!ref.startsWith('rec-')) return null;
  const rec = await db.prepare('SELECT * FROM assinaturas_recorrentes WHERE id = ?').bind(Number(ref.slice(4))).first();
  if (!rec) return null;
  return registrarCobranca(db, rec, {
    pagamentoId: pag.id,
    statusMP: pag.status,
    valorBase: pag.transaction_amount,
    valorPago: pag.transaction_details?.total_paid_amount,
  });
}

// Confere no Mercado Pago a assinatura e as cobranças dela, sem depender do aviso.
async function conferirRecorrente(env, db, rec) {
  if (!rec?.mp_preapproval || !mpConfigurado(env)) return rec;
  const pre = await chamarMP(env, '/preapproval/' + rec.mp_preapproval);
  await atualizarRecorrente(db, pre);
  try {
    const busca = await chamarMP(env, `/v1/payments/search?external_reference=rec-${rec.id}&sort=date_created&criteria=desc&limit=30`);
    for (const pag of busca.results || []) await registrarPagamentoDeRecorrente(db, pag);
  } catch (e) {
    if (!(e instanceof ErroMP)) throw e;
  }
  try {
    const busca = await chamarMP(env, `/authorized_payments/search?preapproval_id=${rec.mp_preapproval}`);
    for (const ap of busca.results || []) await registrarCobrancaAutorizada(db, ap);
  } catch (e) {
    if (!(e instanceof ErroMP)) throw e;
  }
  return db.prepare('SELECT * FROM assinaturas_recorrentes WHERE id = ?').bind(rec.id).first();
}

async function cancelarRecorrente(env, db, rec) {
  if (rec.mp_preapproval && mpConfigurado(env)) {
    await chamarMP(env, '/preapproval/' + rec.mp_preapproval, { metodo: 'PUT', corpo: { status: 'cancelled' } });
  }
  await db
    .prepare("UPDATE assinaturas_recorrentes SET status = 'cancelada', cancelado_em = ?, atualizado_em = ? WHERE id = ?")
    .bind(agoraISO(), agoraISO(), rec.id)
    .run();
}

async function rotasAssinatura(request, env, db, [b, c]) {
  const metodo = request.method;

  // Aviso do Mercado Pago (público). O conteúdo do aviso nunca é usado: o pagamento é buscado lá.
  if (b === 'webhook' && metodo === 'POST') {
    const url = new URL(request.url);
    let d = {};
    try {
      d = JSON.parse((await request.text()) || '{}');
    } catch {
      d = {};
    }
    const tipo = d.type || d.topic || url.searchParams.get('type') || url.searchParams.get('topic');
    const id = String(d.data?.id || url.searchParams.get('data.id') || url.searchParams.get('id') || '');
    const tipos = {
      payment: /^\d{1,30}$/,
      subscription_preapproval: /^[a-z0-9]{1,64}$/i,
      subscription_authorized_payment: /^\d{1,30}$/,
    };
    if (!tipos[tipo] || !tipos[tipo].test(id)) return json({ ok: true });
    if (!(await avisoAutentico(env, request, url.searchParams.get('data.id') || id))) throw new Falha('Aviso não reconhecido.', 401);
    if (tipo === 'payment') {
      const pag = await chamarMP(env, '/v1/payments/' + id);
      if (!(await registrarPagamentoDeRecorrente(db, pag))) await registrarPagamentoMP(db, pag);
    } else if (tipo === 'subscription_preapproval') {
      await atualizarRecorrente(db, await chamarMP(env, '/preapproval/' + id));
    } else {
      await registrarCobrancaAutorizada(db, await chamarMP(env, '/authorized_payments/' + id));
    }
    return json({ ok: true });
  }

  const p = await personalLogado(request, db, { livre: true });
  const config = await configDoApp(db);

  if (!b && metodo === 'GET') {
    const lista = (
      await db.prepare("SELECT * FROM assinatura_pagamentos WHERE personal_id = ? AND status != 'aguardando' ORDER BY id DESC LIMIT 12").bind(p.id).all()
    ).results || [];
    const rec = await db.prepare('SELECT * FROM assinaturas_recorrentes WHERE personal_id = ? AND status != ? ORDER BY id DESC LIMIT 1').bind(p.id, 'recusada').first();
    return json({
      nome: p.nome,
      email: p.email,
      assinatura: assinaturaPublica(p),
      planos: tabelaPlanos(config),
      configurado: mpConfigurado(env),
      // Renovação automática: precisa da chave pública do Mercado Pago para o formulário de cartão no app.
      recorrenteDisponivel: mpConfigurado(env) && !!env.MP_PUBLIC_KEY,
      chavePublica: env.MP_PUBLIC_KEY || null,
      recorrente: recorrentePublica(rec),
      pagamentos: lista.map(pagamentoPublico),
    });
  }

  if (b === 'checkout' && metodo === 'POST') {
    if (p.bloqueado) throw new Falha('Sua conta está suspensa. Fale com o suporte.', 403);
    if (p.cortesia) throw new Falha('Seu acesso já está liberado, sem custo.');
    const d = await corpo(request);
    if (!PLANOS.includes(d.plano)) throw new Falha('Escolha um plano.');
    if (!METODOS.includes(d.metodo)) throw new Falha('Escolha Pix ou cartão.');
    if (!mpConfigurado(env)) throw new Falha('O pagamento pelo app ainda está sendo configurado. Fale com o suporte.', 503);
    const valor = valorCobrado(config, d.plano, d.metodo);
    const agora = agoraISO();
    const r = await db
      .prepare("INSERT INTO assinatura_pagamentos (personal_id, plano, metodo, valor, status, criado_em, atualizado_em) VALUES (?, ?, ?, ?, 'aguardando', ?, ?)")
      .bind(p.id, d.plano, d.metodo, valor, agora, agora)
      .run();
    const registro = { id: r.meta.last_row_id, plano: d.plano, metodo: d.metodo, valor };
    const origem = new URL(request.url).origin;
    // Pix: código na tela do app, sem sair para o Mercado Pago.
    if (d.metodo === 'pix') {
      const pag = await chamarMP(env, '/v1/payments', {
        metodo: 'POST',
        corpo: montarPix({ registro, personal: p, origem }),
        idempotencia: 'renova-pix-' + registro.id,
      });
      const pix = dadosDoPix(pag);
      await db.prepare('UPDATE assinatura_pagamentos SET mp_pagamento = ? WHERE id = ?').bind(String(pag.id || ''), registro.id).run();
      return json({ id: registro.id, valor, pix });
    }
    // Cartão: checkout do Mercado Pago, onde dá para pagar sem conta, só com os dados do cartão.
    const pref = await chamarMP(env, '/checkout/preferences', {
      metodo: 'POST',
      corpo: montarPreferencia({ registro, personal: p, origem, parcelas: parcelasDoPlano(config, d.plano) }),
      idempotencia: 'renova-pref-' + registro.id,
    });
    await db.prepare('UPDATE assinatura_pagamentos SET mp_preferencia = ? WHERE id = ?').bind(String(pref.id || ''), registro.id).run();
    return json({ id: registro.id, url: linkDoCheckout(env, pref) });
  }

  // Renovação automática: o app manda o token do cartão (gerado pelo formulário do Mercado Pago na tela).
  if (b === 'recorrente' && !c && metodo === 'POST') {
    if (p.bloqueado) throw new Falha('Sua conta está suspensa. Fale com o suporte.', 403);
    if (p.cortesia) throw new Falha('Seu acesso já está liberado, sem custo.');
    if (!mpConfigurado(env) || !env.MP_PUBLIC_KEY) throw new Falha('A renovação automática ainda está sendo configurada. Use o Pix ou o cartão parcelado.', 503);
    const d = await corpo(request);
    if (!PLANOS.includes(d.plano)) throw new Falha('Escolha um plano.');
    const token = String(d.token || '');
    if (!/^[a-zA-Z0-9]{8,64}$/.test(token)) throw new Falha('Confira os dados do cartão.');
    if (await recorrenteAtual(db, p.id)) throw new Falha('Você já tem renovação automática ativa. Cancele na aba Conta antes de trocar de plano.');
    const agora = agoraISO();
    const r = await db
      .prepare("INSERT INTO assinaturas_recorrentes (personal_id, plano, valor, status, criado_em, atualizado_em) VALUES (?, ?, ?, 'criada', ?, ?)")
      .bind(p.id, d.plano, config[d.plano], agora, agora)
      .run();
    const recorrente = { id: r.meta.last_row_id, plano: d.plano, valor: config[d.plano] };
    let pre;
    try {
      pre = await chamarMP(env, '/preapproval', {
        metodo: 'POST',
        corpo: montarRecorrente({ recorrente, personal: p, origem: new URL(request.url).origin, token, meses: MESES_DO_PLANO[d.plano] }),
        idempotencia: 'renova-rec-' + recorrente.id,
      });
    } catch (e) {
      await db.prepare("UPDATE assinaturas_recorrentes SET status = 'recusada', atualizado_em = ? WHERE id = ?").bind(agoraISO(), recorrente.id).run();
      if (e instanceof ErroMP && e.mpStatus >= 400 && e.mpStatus < 500) {
        throw new Falha('O cartão não foi aceito para cobrança automática. Confira os dados, use outro cartão de crédito ou pague com Pix.');
      }
      throw e;
    }
    await atualizarRecorrente(db, { ...pre, external_reference: 'rec-' + recorrente.id });
    // A primeira cobrança sai em até 1 hora. Se o painel estiver travado, libera 1 dia enquanto isso.
    if (!temAcesso(p) && statusRecorrenteDoMP(pre.status) === 'ativa') {
      await db.prepare('UPDATE personais SET acesso_ate = ? WHERE id = ?').bind(new Date(Date.now() + DIA_MS).toISOString(), p.id).run();
    }
    const depois = await db.prepare('SELECT * FROM personais WHERE id = ?').bind(p.id).first();
    const rec = await db.prepare('SELECT * FROM assinaturas_recorrentes WHERE id = ?').bind(recorrente.id).first();
    return json({ recorrente: recorrentePublica(rec), assinatura: assinaturaPublica(depois) });
  }

  if (b === 'recorrente' && c === 'cancelar' && metodo === 'POST') {
    const rec = await recorrenteAtual(db, p.id);
    if (!rec) throw new Falha('Você não tem renovação automática ativa.');
    await cancelarRecorrente(env, db, rec);
    return json({ ok: true, assinatura: assinaturaPublica(p) });
  }

  if (b === 'recorrente' && c === 'verificar' && metodo === 'POST') {
    const rec = await db.prepare('SELECT * FROM assinaturas_recorrentes WHERE personal_id = ? ORDER BY id DESC LIMIT 1').bind(p.id).first();
    const atualizada = rec ? await conferirRecorrente(env, db, rec) : null;
    const depois = await db.prepare('SELECT * FROM personais WHERE id = ?').bind(p.id).first();
    return json({ recorrente: recorrentePublica(atualizada), assinatura: assinaturaPublica(depois) });
  }

  // Volta do checkout: confere na hora, sem esperar o aviso do Mercado Pago.
  if (b === 'verificar' && metodo === 'POST') {
    const d = await corpo(request);
    const registro = await db.prepare('SELECT * FROM assinatura_pagamentos WHERE id = ? AND personal_id = ?').bind(Number(d.id), p.id).first();
    if (!registro) throw new Falha('Pagamento não encontrado.', 404);
    const atualizado = await conferirNoMP(env, db, registro);
    const depois = await db.prepare('SELECT * FROM personais WHERE id = ?').bind(p.id).first();
    return json({ status: atualizado.status, assinatura: assinaturaPublica(depois) });
  }

  throw new Falha('Caminho não encontrado.', 404);
}

// ---------- Administração (/admin) ----------
// Entrada com a chave guardada como segredo ADMIN_KEY na Cloudflare; a sessão dura 12 horas.

const DOZE_HORAS = 12 * 3600;
const resumoSha = async (t) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(t || ''))));
const cookieAdmin = (token, duracao) => `admin=${token}; Path=/api/admin; HttpOnly; Secure; SameSite=Strict; Max-Age=${duracao}`;

async function adminLogado(request, env, db, chaveEnviada = null) {
  const certa = String(env.ADMIN_KEY || '');
  if (certa.length < 20) throw new Falha('A área de administração ainda não foi configurada.', 503);
  if (chaveEnviada != null) {
    if (!iguais(await resumoSha(chaveEnviada), await resumoSha(certa))) throw new Falha('Chave de administração incorreta.', 401);
    return;
  }
  const token = lerCookie(request, 'admin');
  const sessao = token && (await db.prepare('SELECT token FROM admin_sessoes WHERE token = ? AND expira_em > ?').bind(token, Math.floor(Date.now() / 1000)).first());
  if (!sessao) throw new Falha('Entre com a chave de administração.', 401);
}

async function listarUsuarios(db, id = null) {
  const r = await db
    .prepare(
      'SELECT p.id, p.nome, p.email, p.slug, p.criado_em, p.plano, p.acesso_ate, p.cortesia, p.bloqueado, ' +
        'p.celular, p.novidades_em, p.novidades_retirada_em, p.contatos, ' +
        "(SELECT COUNT(*) FROM alunos al WHERE al.personal_id = p.id AND al.status = 'ativo') AS ativos, " +
        "((SELECT COUNT(*) FROM pagamentos g JOIN alunos al ON al.id = g.aluno_id WHERE al.personal_id = p.id AND g.status = 'confirmado') + " +
        '(SELECT COUNT(*) FROM pacotes k JOIN alunos al ON al.id = k.aluno_id WHERE al.personal_id = p.id)) AS baixas, ' +
        "(SELECT COUNT(*) FROM alunos al WHERE al.personal_id = p.id AND al.status != 'inativo') AS alunos, " +
        "(SELECT COALESCE(SUM(g.valor), 0) FROM assinatura_pagamentos g WHERE g.personal_id = p.id AND g.status = 'aprovado') AS total_pago, " +
        "(SELECT MAX(g.aprovado_em) FROM assinatura_pagamentos g WHERE g.personal_id = p.id AND g.status = 'aprovado') AS ultimo_pagamento, " +
        "(SELECT r.status FROM assinaturas_recorrentes r WHERE r.personal_id = p.id AND r.status IN ('ativa', 'pausada') ORDER BY r.id DESC LIMIT 1) AS renovacao, " +
        "(SELECT r.proxima_cobranca FROM assinaturas_recorrentes r WHERE r.personal_id = p.id AND r.status IN ('ativa', 'pausada') ORDER BY r.id DESC LIMIT 1) AS proxima_cobranca " +
        `FROM personais p ${id ? 'WHERE p.id = ?' : ''} ORDER BY p.criado_em DESC`
    )
    .bind(...(id ? [id] : []))
    .all();
  const agora = new Date();
  return (r.results || []).map((u) => ({
    id: u.id,
    nome: u.nome,
    email: u.email,
    celular: u.celular || '',
    novidades: aceitaNovidades(u),
    ativos: u.ativos,
    contatos: lerContatos(u.contatos), // { tipo: data do envio }
    momento: momentoDoContato(u, { alunos: u.ativos, baixas: u.baixas }, agora),
    slug: u.slug,
    criadoEm: u.criado_em,
    alunos: u.alunos,
    totalPago: u.total_pago,
    ultimoPagamento: u.ultimo_pagamento,
    cortesia: !!u.cortesia,
    bloqueado: !!u.bloqueado,
    renovacao: u.renovacao || null, // renovação automática: 'ativa', 'pausada' ou null
    proximaCobranca: u.proxima_cobranca || null,
    ...assinaturaPublica(u, agora),
  }));
}

async function resumoAdmin(env, db, config) {
  const usuarios = await listarUsuarios(db);
  const agora = new Date();
  const conta = (s) => usuarios.filter((u) => u.situacao === s).length;
  const ativos = usuarios.filter((u) => u.situacao === 'ativa');
  const porPlano = Object.fromEntries(PLANOS.map((pl) => [pl, ativos.filter((u) => u.plano === pl).length]));
  const mensais = porPlano.mensal;
  const anuais = porPlano.anual;
  const pags = (await db.prepare("SELECT metodo, valor, status, aprovado_em, criado_em, atualizado_em FROM assinatura_pagamentos WHERE status != 'aguardando'").all()).results || [];
  const aprovados = pags.filter((g) => g.status === 'aprovado');
  const mesAgora = mesBR(agora.toISOString());
  const serie = [];
  for (let i = 11; i >= 0; i--) {
    const mes = somaMes(mesAgora, -i);
    const doMes = aprovados.filter((g) => mesBR(g.aprovado_em || g.criado_em) === mes);
    serie.push({ mes, rotulo: rotuloMes(mes), valor: doMes.reduce((t, g) => t + g.valor, 0), quantidade: doMes.length });
  }
  const doMesAtual = aprovados.filter((g) => mesBR(g.aprovado_em || g.criado_em) === mesAgora);
  const porMetodo = Object.fromEntries(['pix', 'cartao', 'recorrente', 'manual'].map((m) => [m, doMesAtual.filter((g) => g.metodo === m).reduce((t, g) => t + g.valor, 0)]));
  const pagantes = usuarios.filter((u) => u.totalPago > 0).length;
  const encerrados = conta('teste_encerrado');
  const limite30 = new Date(agora.getTime() - 30 * DIA_MS).toISOString();
  return {
    usuarios: {
      total: usuarios.length,
      teste: conta('teste'),
      ativa: ativos.length,
      cortesia: conta('cortesia'),
      testeEncerrado: encerrados,
      vencida: conta('vencida'),
      bloqueada: conta('bloqueada'),
      novos30: usuarios.filter((u) => u.criadoEm >= limite30).length,
      chamar: usuarios.filter((u) => u.momento && !u.contatos[u.momento]).length, // esperam uma mensagem
      pagantes,
    },
    assinantes: { mensais, anuais, porPlano, renovacaoAutomatica: ativos.filter((u) => u.renovacao === 'ativa').length },
    mrr: PLANOS.reduce((t, pl) => t + porPlano[pl] * Math.round(config[pl] / MESES_DO_PLANO[pl]), 0),
    receita: {
      mes: serie[11].valor,
      mesAnterior: serie[10].valor,
      total: aprovados.reduce((t, g) => t + g.valor, 0),
      porMetodo,
      serie,
    },
    conversao: pagantes + encerrados ? Math.round((pagantes / (pagantes + encerrados)) * 100) : null,
    pendentes: pags.filter((g) => g.status === 'pendente').length,
    divergentes: pags.filter((g) => g.status === 'divergente').length,
    // Estornos e contestações dos últimos 30 dias (o acesso já foi reduzido sozinho).
    estornados30: pags.filter((g) => g.status === 'reembolsado' && (g.atualizado_em || g.criado_em) >= limite30).length,
    vencendo: ativos
      .filter((u) => u.diasRestantes <= 7)
      .sort((x, y) => x.diasRestantes - y.diasRestantes)
      .map((u) => ({ id: u.id, nome: u.nome, plano: u.plano, diasRestantes: u.diasRestantes })),
    terminandoTeste: usuarios.filter((u) => u.situacao === 'teste' && u.diasRestantes <= 2).length,
    configurado: mpConfigurado(env),
    avisoProtegido: !!env.MP_WEBHOOK_SECRET,
  };
}

async function rotasAdmin(request, env, db, [b, c, d4]) {
  const metodo = request.method;

  if (b === 'entrar' && metodo === 'POST') {
    const d = await corpo(request);
    await adminLogado(request, env, db, String(d.chave || ''));
    const token = aleatorio(32);
    const agora = Math.floor(Date.now() / 1000);
    await db.batch([
      db.prepare('DELETE FROM admin_sessoes WHERE expira_em < ?').bind(agora),
      db.prepare('INSERT INTO admin_sessoes (token, expira_em) VALUES (?, ?)').bind(token, agora + DOZE_HORAS),
    ]);
    return json({ ok: true }, 200, { 'set-cookie': cookieAdmin(token, DOZE_HORAS) });
  }

  if (b === 'sair' && metodo === 'POST') {
    const token = lerCookie(request, 'admin');
    if (token) await db.prepare('DELETE FROM admin_sessoes WHERE token = ?').bind(token).run();
    return json({ ok: true }, 200, { 'set-cookie': cookieAdmin('', 0) });
  }

  // Código de recuperação de senha para um personal. Aceita a chave no pedido ou a sessão.
  if (b === 'codigo' && metodo === 'POST') {
    const d = await corpo(request);
    await adminLogado(request, env, db, d.chave == null ? null : String(d.chave));
    const email = String(d.email || '').trim().toLowerCase();
    const p = await db.prepare('SELECT id, nome, email FROM personais WHERE email = ?').bind(email).first();
    if (!p) throw new Falha('Não existe conta com esse e-mail.', 404);
    return json({ nome: p.nome, email: p.email, codigo: await trocarCodigo(db, p.id) });
  }

  await adminLogado(request, env, db);
  const config = await configDoApp(db);

  if (b === 'resumo' && metodo === 'GET') {
    const resumo = await resumoAdmin(env, db, config);
    const limite30 = new Date(Date.now() - 30 * DIA_MS).toISOString();
    const exclusoes = (await db.prepare('SELECT * FROM contas_excluidas ORDER BY excluida_em DESC LIMIT 50').all()).results || [];
    const total = await db.prepare('SELECT COUNT(*) AS n, SUM(excluida_em >= ?) AS ultimos30 FROM contas_excluidas').bind(limite30).first();
    return json({
      ...resumo,
      exclusoes: {
        total: total.n,
        ultimos30: total.ultimos30 || 0,
        recentes: exclusoes.map((x) => ({
          em: x.excluida_em, nome: x.nome, email: x.email, plano: x.plano, situacao: x.situacao,
          alunos: x.alunos, criadaEm: x.criada_em, motivo: x.motivo, detalhe: x.detalhe,
        })),
      },
      backup: { configurado: !!env.BACKUPS, ultimo: await ultimoBackup(db) },
    });
  }

  // Aba Visitas: Google Analytics da página de vendas e contador de uso das telas.
  if (b === 'visitas' && !c && metodo === 'GET') {
    const pedido = Number(new URL(request.url).searchParams.get('dias'));
    const dias = PERIODOS.includes(pedido) ? pedido : 7;
    const desde = new Date(Date.parse(dataISO(hojeBR()) + 'T12:00:00Z') - (dias - 1) * DIA_MS).toISOString().slice(0, 10);
    const [analytics, uso] = await Promise.all([lerAnalytics(env, dias), lerUso(db, desde)]);
    return json({ dias, analytics, uso });
  }

  // Cópias de segurança: lista, cópia na hora e download (JSON; o README explica como restaurar).
  if (b === 'backups' && !c && metodo === 'GET') {
    return json({ configurado: !!env.BACKUPS, manter: MANTER, ultimo: await ultimoBackup(db), backups: await listarBackups(env) });
  }
  if (b === 'backups' && !c && metodo === 'POST') {
    const r = await fazerBackup(env);
    if (!r.ok) throw new Falha('A cópia não foi feita: ' + r.erro, 500);
    return json(r);
  }
  if (b === 'backups' && c && metodo === 'GET') {
    const texto = await lerBackup(env, c);
    if (!texto) throw new Falha('Cópia não encontrada.', 404);
    return new Response(texto, {
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'content-disposition': `attachment; filename="renova-ai-backup-${c}.json"`,
        'cache-control': 'no-store',
      },
    });
  }

  if (b === 'usuarios' && !c && metodo === 'GET') return json({ usuarios: await listarUsuarios(db) });

  if (b === 'usuarios' && c) {
    const u = await db.prepare('SELECT * FROM personais WHERE id = ?').bind(Number(c)).first();
    if (!u) throw new Falha('Usuário não encontrado.', 404);
    const d = await corpo(request);

    // Ajustes de acesso: somar dias, definir a data final, cortesia e suspensão.
    if (!d4 && metodo === 'PUT') {
      const agora = new Date();
      if (d.acao === 'dias') {
        const dias = inteiro(d.dias, -3650, 3650, 'dias');
        const atual = u.acesso_ate ? new Date(u.acesso_ate) : agora;
        const base = dias > 0 && atual < agora ? agora : atual;
        await db.prepare('UPDATE personais SET acesso_ate = ? WHERE id = ?').bind(new Date(base.getTime() + dias * DIA_MS).toISOString(), u.id).run();
      } else if (d.acao === 'ate') {
        const data = dataValida(d.data, 'data');
        await db.prepare('UPDATE personais SET acesso_ate = ? WHERE id = ?').bind(new Date(data + 'T23:59:59-03:00').toISOString(), u.id).run();
      } else if (d.acao === 'cortesia') {
        await db.prepare('UPDATE personais SET cortesia = ? WHERE id = ?').bind(d.ativa ? 1 : 0, u.id).run();
      } else if (d.acao === 'bloquear') {
        await db.prepare('UPDATE personais SET bloqueado = ? WHERE id = ?').bind(d.ativo ? 1 : 0, u.id).run();
      } else if (d.acao === 'contato') {
        // A administração abriu o WhatsApp ou o e-mail com a mensagem pronta (ou desfez a anotação).
        if (!TIPOS_CONTATO.includes(d.tipo)) throw new Falha('Mensagem desconhecida.');
        if (d.tipo === 'novidade' && !d.desfazer && !aceitaNovidades(u)) throw new Falha('Este personal não autorizou receber novidades e ofertas.');
        const contatos = lerContatos(u.contatos);
        if (d.desfazer) delete contatos[d.tipo];
        else contatos[d.tipo] = agora.toISOString();
        await db.prepare('UPDATE personais SET contatos = ? WHERE id = ?').bind(JSON.stringify(contatos), u.id).run();
      } else if (d.acao === 'cancelarRenovacao') {
        const rec = await recorrenteAtual(db, u.id);
        if (!rec) throw new Falha('Este usuário não tem renovação automática ativa.');
        await cancelarRecorrente(env, db, rec);
      } else if (d.acao === 'conferirRenovacao') {
        const rec = await db.prepare('SELECT * FROM assinaturas_recorrentes WHERE personal_id = ? ORDER BY id DESC LIMIT 1').bind(u.id).first();
        if (!rec) throw new Falha('Este usuário nunca ativou a renovação automática.');
        await conferirRecorrente(env, db, rec);
      } else throw new Falha('Ação desconhecida.');
      return json({ usuario: (await listarUsuarios(db, u.id))[0] });
    }

    // Pagamento recebido fora do app (ex.: Pix direto): registra e libera o acesso do plano.
    if (d4 === 'pagamento' && metodo === 'POST') {
      if (!PLANOS.includes(d.plano)) throw new Falha('Escolha o plano.');
      const valor = inteiro(d.valor, 0, 10000000, 'valor');
      const agora = agoraISO();
      const r = await db
        .prepare(
          "INSERT INTO assinatura_pagamentos (personal_id, plano, metodo, valor, valor_pago, parcelas, status, observacao, criado_em, atualizado_em, aprovado_em) VALUES (?, ?, 'manual', ?, ?, 1, 'aprovado', ?, ?, ?, ?)"
        )
        .bind(u.id, d.plano, valor, valor, String(d.observacao || '').trim().slice(0, 200) || null, agora, agora, agora)
        .run();
      await liberarPagamento(db, { id: r.meta.last_row_id, personal_id: u.id, plano: d.plano });
      return json({ usuario: (await listarUsuarios(db, u.id))[0] });
    }
  }

  if (b === 'pagamentos' && !c && metodo === 'GET') {
    const todos = new URL(request.url).searchParams.get('todos') === '1';
    const r = await db
      .prepare(
        // LEFT JOIN: os pagamentos de quem apagou a conta continuam na lista (obrigação fiscal).
        'SELECT g.*, p.nome, p.email, p.id IS NULL AS conta_excluida FROM assinatura_pagamentos g LEFT JOIN personais p ON p.id = g.personal_id ' +
          (todos ? '' : "WHERE g.status != 'aguardando' ") +
          'ORDER BY g.id DESC LIMIT 300'
      )
      .all();
    return json({ pagamentos: (r.results || []).map(pagamentoPublico) });
  }

  if (b === 'pagamentos' && c && d4 === 'verificar' && metodo === 'POST') {
    const registro = await db.prepare('SELECT * FROM assinatura_pagamentos WHERE id = ?').bind(Number(c)).first();
    if (!registro) throw new Falha('Pagamento não encontrado.', 404);
    if (!mpConfigurado(env)) throw new Falha('O Mercado Pago ainda não foi configurado.', 503);
    const atualizado = await conferirNoMP(env, db, registro);
    return json({ status: atualizado.status });
  }

  if (b === 'config') {
    if (metodo === 'PUT') {
      const d = await corpo(request);
      let nova;
      try {
        nova = validarConfig(d);
      } catch (e) {
        throw new Falha(e.message);
      }
      await db
        .prepare("INSERT INTO meta (chave, valor) VALUES ('config_assinatura', ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor")
        .bind(JSON.stringify(nova))
        .run();
      return json({ config: nova, planos: tabelaPlanos(nova), configurado: mpConfigurado(env), avisoProtegido: !!env.MP_WEBHOOK_SECRET, chavePublica: !!env.MP_PUBLIC_KEY });
    }
    if (metodo === 'GET') {
      return json({ config, planos: tabelaPlanos(config), configurado: mpConfigurado(env), avisoProtegido: !!env.MP_WEBHOOK_SECRET, chavePublica: !!env.MP_PUBLIC_KEY });
    }
  }

  throw new Falha('Caminho não encontrado.', 404);
}

// "partes" é o caminho depois de /api/, já separado: /api/alunos/3 vira ['alunos', '3'].
export async function atenderApi(request, env, partes) {
  try {
    if (!env.DB) throw new Falha('O banco de dados ainda não foi ligado a este app (binding "DB").', 500);
    await prepararBanco(env.DB);
    return await rotear(request, env, partes);
  } catch (e) {
    if (e instanceof Falha) return json({ erro: e.message, ...e.dados }, e.status);
    if (e instanceof ErroMP) return json({ erro: e.message + ' Tente de novo em instantes.' }, mpConfigurado(env) ? 502 : 503);
    console.error(e);
    return json({ erro: 'Algo deu errado do nosso lado. Tente de novo em instantes.' }, 500);
  }
}
