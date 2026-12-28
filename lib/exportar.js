// Exportação dos dados do personal (LGPD, portabilidade): cópia completa em JSON e planilhas em CSV.
// As planilhas usam ";" e vírgula decimal, como o Excel e o Google Planilhas em português esperam.

const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const SITUACAO_ALUNO = { novo: 'Cadastro a confirmar', ativo: 'Ativo', inativo: 'Inativo' };

const lerJSON = (t) => {
  if (!t) return null;
  try {
    return JSON.parse(t);
  } catch {
    return t;
  }
};

async function todas(db, sql, ...valores) {
  return (await db.prepare(sql).bind(...valores).all()).results || [];
}

const dataBR = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');
const mesBR = (mes) => (mes ? `${mes.slice(5, 7)}/${mes.slice(0, 4)}` : '');
// "(62) 912345678": o formato do app, que o Excel não transforma em número.
const whatsBR = (w) => {
  const d = String(w || '').replace(/\D/g, '');
  return d.length >= 12 && d.startsWith('55') ? `(${d.slice(2, 4)}) ${d.slice(4)}` : w || '';
};
const reais = (centavos) => (centavos == null ? '' : (centavos / 100).toFixed(2).replace('.', ','));

function celula(v) {
  const t = v == null ? '' : String(v);
  return /[";\r\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
}

// BOM no início para o Excel abrir os acentos certos.
export function montarCSV(cabecalho, linhas) {
  return '﻿' + [cabecalho, ...linhas].map((l) => l.map(celula).join(';')).join('\r\n') + '\r\n';
}

// Tudo o que o Renova.AI guarda do personal e dos alunos dele, exceto senhas, sessões e códigos de acesso.
export async function dadosCompletos(db, p) {
  const id = p.id;
  const alunos = await todas(db, 'SELECT * FROM alunos WHERE personal_id = ? ORDER BY nome', id);
  const doAluno = (tabela, ordem) =>
    todas(db, `SELECT t.* FROM ${tabela} t JOIN alunos a ON a.id = t.aluno_id WHERE a.personal_id = ? ORDER BY ${ordem}`, id);
  const [pagamentos, pausas, pacotes, aulas, horarios, propostas, frases, pagadores, assinatura, acessos] = await Promise.all([
    doAluno('pagamentos', 't.aluno_id, t.mes'),
    doAluno('pausas', 't.aluno_id, t.inicio'),
    doAluno('pacotes', 't.aluno_id, t.recebido_em'),
    doAluno('aulas', 't.aluno_id, t.data'),
    doAluno('horarios', 't.aluno_id, t.dia, t.hora'),
    todas(db, 'SELECT * FROM propostas WHERE personal_id = ? ORDER BY criado_em', id),
    todas(db, 'SELECT texto, ativa, origem FROM frases WHERE personal_id = ?', id),
    todas(db, 'SELECT nome, aluno_id, criado_em FROM pagadores WHERE personal_id = ?', id),
    todas(db, 'SELECT plano, metodo, valor, status, valor_pago, parcelas, criado_em, aprovado_em FROM assinatura_pagamentos WHERE personal_id = ? ORDER BY criado_em', id),
    todas(db, 'SELECT evento, ip, agente, em FROM acessos WHERE personal_id = ? ORDER BY em', id),
  ]);
  return {
    exportadoEm: new Date().toISOString(),
    observacao: 'Valores em centavos. Cópia dos seus dados no Renova.AI.',
    personal: {
      nome: p.nome,
      email: p.email,
      celular: p.celular || null,
      novidades: { autorizadasEm: p.novidades_em || null, retiradasEm: p.novidades_retirada_em || null },
      linkConvite: p.slug,
      pix: { tipo: p.pix_tipo, chave: p.pix_chave, nome: p.pix_nome, cidade: p.pix_cidade },
      valorPadrao: p.valor_padrao,
      diaPadrao: p.dia_padrao,
      tomDasMensagens: p.tom,
      modalidades: p.modalidades,
      usaAgenda: p.usa_agenda,
      agenda: lerJSON(p.agenda),
      modeloDaProposta: lerJSON(p.proposta),
      anamneseNoConvite: p.anamnese_ativa !== 0,
      foto: p.foto || null,
      plano: p.plano,
      acessoAte: p.acesso_ate,
      criadoEm: p.criado_em,
      termos: { versao: p.termos_versao, aceitosEm: p.termos_aceitos_em },
    },
    // O código do link do aluno (token) fica de fora: ele dá acesso ao cartão do aluno.
    alunos: alunos.map(({ token, personal_id, anamnese, ...a }) => ({ ...a, anamnese: lerJSON(anamnese) })),
    mensalidades: pagamentos,
    pausas,
    pacotes,
    aulas,
    horarios,
    propostas: propostas.map(({ token, personal_id, conteudo, ...x }) => ({ ...x, conteudo: lerJSON(conteudo) })),
    frases,
    pagadores,
    assinaturaDoApp: assinatura,
    registrosDeAcesso: acessos,
  };
}

export async function csvAlunos(db, p) {
  const alunos = await todas(db, 'SELECT * FROM alunos WHERE personal_id = ? ORDER BY nome', p.id);
  const horarios = await todas(db, 'SELECT h.* FROM horarios h JOIN alunos a ON a.id = h.aluno_id WHERE a.personal_id = ? ORDER BY h.dia, h.hora', p.id);
  const porAluno = new Map();
  for (const h of horarios) porAluno.set(h.aluno_id, [...(porAluno.get(h.aluno_id) || []), `${DIAS[h.dia]} ${h.hora}`]);
  return montarCSV(
    ['Nome', 'WhatsApp', 'Modalidade', 'Cobrança', 'Situação', 'Valor (R$)', 'Dia do vencimento', 'Aulas no pacote', 'Início', 'Aniversário', 'Horários', 'Cadastrado em'],
    alunos.map((a) => [
      a.nome,
      whatsBR(a.whatsapp),
      a.modalidade === 'online' ? 'Online' : 'Presencial',
      a.modo === 'pacote' ? 'Pacote de aulas' : 'Mensalidade',
      SITUACAO_ALUNO[a.status] || a.status,
      reais(a.valor),
      a.dia_venc ?? '',
      a.modo === 'pacote' ? a.pacote_aulas ?? '' : '',
      dataBR(a.data_inicio) || mesBR(a.mes_inicio),
      a.nascimento ? a.nascimento.split('-').reverse().join('/') : '',
      (porAluno.get(a.id) || []).join(', '),
      dataBR(a.criado_em),
    ])
  );
}

export async function csvPagamentos(db, p, hojeISO) {
  const mensalidades = await todas(
    db,
    'SELECT pg.*, a.nome FROM pagamentos pg JOIN alunos a ON a.id = pg.aluno_id WHERE a.personal_id = ? ORDER BY pg.mes, a.nome',
    p.id
  );
  const pacotes = await todas(
    db,
    'SELECT k.*, a.nome FROM pacotes k JOIN alunos a ON a.id = k.aluno_id WHERE a.personal_id = ? ORDER BY k.recebido_em, a.nome',
    p.id
  );
  const situacao = (m) => {
    if (m.status === 'confirmado') return 'Pago';
    if (m.status === 'informado') return 'Aluno avisou que pagou';
    if (m.status === 'dispensado') return 'Dispensado';
    if (m.status === 'pausa') return 'Em pausa (não cobrado)';
    if (m.status === 'anterior') return 'Antes do controle pelo app';
    return m.vencimento && m.vencimento < hojeISO ? 'Em atraso' : 'Em aberto';
  };
  const linhas = [
    ...mensalidades.map((m) => [
      m.nome, 'Mensalidade', mesBR(m.mes), dataBR(m.vencimento), reais(m.valor_previsto), situacao(m),
      m.status === 'confirmado' ? dataBR(m.recebido_em || m.confirmado_em) : '', m.status === 'confirmado' ? reais(m.valor_recebido ?? m.valor_previsto) : '',
    ]),
    ...pacotes.map((k) => [k.nome, `Pacote de ${k.aulas} aulas`, '', '', reais(k.valor), 'Pago', dataBR(k.recebido_em), reais(k.valor)]),
  ];
  return montarCSV(['Aluno', 'Tipo', 'Referência', 'Vencimento', 'Valor previsto (R$)', 'Situação', 'Recebido em', 'Valor recebido (R$)'], linhas);
}
