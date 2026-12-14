// Agenda do personal: grade de atendimento, horários fixos de cada aluno e vagas livres.
// As regras de horário (geração dos horários, rótulos) ficam em public/js/agenda.js, usadas também no celular.
import { DIAS, minutos, horariosDaGrade, chaveHorario, rotuloHora, ordenarHorarios, problemasDaAgenda, HORA } from '../public/js/agenda.js';

const MAX_COMPROMISSOS = 120;
const MAX_FAIXAS = 6;
export const MAX_HORARIOS_ALUNO = 14;

// Confere a grade enviada pelo painel. Lança Error com a primeira mensagem para o personal.
// As regras ficam em public/js/agenda.js (problemasDaAgenda), para o celular mostrar o erro no dia antes de salvar.
// Saída: { duracao, vagas, dias: { '1': [['06:00', '12:00']] }, avulsos?: { '2': ['07:30'] } }
// Compromissos e faixas não passam por aqui: têm rotas próprias e são guardados junto da grade.
export function validarAgenda(d) {
  const { agenda, problemas } = problemasDaAgenda(d);
  if (problemas.length) throw new Error(problemas[0].msg);
  return agenda;
}

// Compromissos do personal (treino, outro local, indisponível): horários da grade que não recebem aluno.
// Entrada: [{ dia, hora, nome }]. Saída ordenada, sem repetidos. Lança Error com a mensagem.
export function validarCompromissos(config, lista) {
  if (!Array.isArray(lista)) throw new Error('Confira os compromissos.');
  if (lista.length > MAX_COMPROMISSOS) throw new Error(`No máximo ${MAX_COMPROMISSOS} compromissos na semana.`);
  const naGrade = new Set(horariosDaGrade(config).map(chaveHorario));
  const vistos = new Map();
  for (const x of lista) {
    const dia = Number(x?.dia);
    const hora = String(x?.hora || '');
    const nome = String(x?.nome || '').trim().replace(/\s+/g, ' ');
    if (!Number.isInteger(dia) || dia < 0 || dia > 6 || !HORA.test(hora)) throw new Error('Confira os compromissos.');
    if (!nome) throw new Error('Dê um nome ao compromisso (ex.: Meu treino).');
    if (nome.length > 20) throw new Error('O nome do compromisso pode ter até 20 caracteres.');
    if (!naGrade.has(`${dia}-${hora}`)) throw new Error(`${DIAS[dia]} ${rotuloHora(hora)} está fora dos seus horários de atendimento.`);
    vistos.set(`${dia}-${hora}`, { dia, hora, nome });
  }
  return ordenarHorarios([...vistos.values()]);
}

// Faixas do dia para o cartão de ocupação: [{ nome, ate }], de 2 a 6, em ordem; a última vai até o fim do dia.
export function validarFaixas(lista) {
  if (!Array.isArray(lista) || lista.length < 2 || lista.length > MAX_FAIXAS) throw new Error(`Use de 2 a ${MAX_FAIXAS} períodos do dia.`);
  let antes = 0;
  return lista.map((f, i) => {
    const nome = String(f?.nome || '').trim().replace(/\s+/g, ' ');
    if (!nome) throw new Error('Dê um nome a cada período do dia.');
    if (nome.length > 20) throw new Error('O nome do período pode ter até 20 caracteres.');
    const ultimo = i === lista.length - 1;
    const ate = ultimo ? '24:00' : String(f?.ate || '');
    if (!ultimo && !HORA.test(ate)) throw new Error(`Confira até que horas vai "${nome}".`);
    if (minutos(ate) <= antes) throw new Error(`"${nome}" precisa terminar depois do período anterior.`);
    antes = minutos(ate);
    return { nome, ate };
  });
}

// Compromissos que deixam de caber numa grade nova (o personal encurtou o atendimento).
export function compromissosFora(config, compromissos) {
  const naGrade = new Set(horariosDaGrade(config).map(chaveHorario));
  return (compromissos || []).filter((c) => !naGrade.has(chaveHorario(c)));
}

export function lerAgenda(texto) {
  if (!texto) return null;
  try {
    const a = JSON.parse(texto);
    return a && a.duracao && a.dias ? a : null;
  } catch {
    return null;
  }
}

// Lista de horários enviada pelo painel ou pelo convite: [{ dia, hora }], sem repetidos.
export function validarHorarios(lista, max = MAX_HORARIOS_ALUNO) {
  if (!Array.isArray(lista)) throw new Error('Confira os horários escolhidos.');
  const vistos = new Map();
  for (const x of lista) {
    const dia = Number(x?.dia);
    const hora = String(x?.hora || '');
    if (!Number.isInteger(dia) || dia < 0 || dia > 6 || !HORA.test(hora)) throw new Error('Confira os horários escolhidos.');
    vistos.set(chaveHorario({ dia, hora }), { dia, hora });
  }
  if (vistos.size > max) throw new Error(`Escolha no máximo ${max} horários.`);
  return ordenarHorarios([...vistos.values()]);
}

// Quem ocupa a vaga: aluno ativo (ou em pausa, que guarda o horário) e cadastro novo aguardando confirmação.
// Aluno inativo não ocupa.
const estadoDe = (a) => (a.status === 'inativo' ? null : a.status === 'novo' ? 'novo' : a.emPausa ? 'pausa' : 'ativo');

// Mapa da semana para o painel.
// alunos: [{ id, nome, status, emPausa, horarios: [{ dia, hora }] }]
// Saída: { horarios: [{ dia, hora, vagas, livres, excedente, ocupantes: [{ id, nome, estado }] }], fora, conflitos, livres, vagas, semHorario }
// "excedente": mais alunos que vagas (ex.: aluno que já treinava informou no convite um horário já ocupado).
export function montarAgenda(config, alunos) {
  const ocupacao = new Map();
  for (const a of alunos) {
    const estado = estadoDe(a);
    if (!estado) continue;
    for (const h of a.horarios || []) {
      const k = chaveHorario(h);
      if (!ocupacao.has(k)) ocupacao.set(k, []);
      ocupacao.get(k).push({ id: a.id, nome: a.nome, estado });
    }
  }
  const grade = horariosDaGrade(config);
  const naGrade = new Set(grade.map(chaveHorario));
  const reservados = new Map((config.compromissos || []).map((c) => [chaveHorario(c), c.nome]));
  // Horário com compromisso não tem vaga; aluno nele (quem já treinava e marcou no convite) vira conflito.
  const horarios = grade.map((h) => {
    const ocupantes = ocupacao.get(chaveHorario(h)) || [];
    const compromisso = reservados.get(chaveHorario(h));
    const vagas = compromisso ? 0 : config.vagas;
    return { ...h, ...(compromisso ? { compromisso } : {}), vagas, ocupantes, livres: Math.max(0, vagas - ocupantes.length), excedente: ocupantes.length > vagas };
  });
  // Aluno com horário que saiu da grade (o personal mudou o atendimento): aparece para ser remanejado.
  const fora = ordenarHorarios(
    [...ocupacao].filter(([k]) => !naGrade.has(k)).map(([k, ocupantes]) => {
      const [dia, hora] = k.split('-');
      return { dia: Number(dia), hora, ocupantes };
    })
  );
  return {
    horarios,
    fora,
    conflitos: horarios.filter((h) => h.excedente).map(({ dia, hora, ocupantes }) => ({ dia, hora, ocupantes })),
    livres: horarios.reduce((t, h) => t + h.livres, 0),
    vagas: horarios.reduce((t, h) => t + h.vagas, 0),
    semHorario: alunos.filter((a) => a.status === 'ativo' && !(a.horarios || []).length).map((a) => ({ id: a.id, nome: a.nome })),
  };
}

// Alunos com horário fora de uma grade (antes de salvar uma grade nova): [{ id, nome, horarios }]
export function foraDaGrade(config, alunos) {
  const naGrade = new Set(horariosDaGrade(config).map(chaveHorario));
  return alunos
    .map((a) => ({ id: a.id, nome: a.nome, horarios: ordenarHorarios((a.horarios || []).filter((h) => !naGrade.has(chaveHorario(h)))) }))
    .filter((a) => a.horarios.length);
}

// Só os horários com vaga, sem nomes: é o que o aluno novo vê no convite.
export function livresDaAgenda(config, alunos) {
  return montarAgenda(config, alunos).horarios.filter((h) => h.livres > 0).map(({ dia, hora }) => ({ dia, hora }));
}

// Confere se os horários de um aluno cabem na agenda. Lança Error com a mensagem.
// Horário antes ou depois do atendimento nunca vale, nem para quem já o tinha.
// A lotação só é conferida nos horários novos, para uma redução de vagas não travar a edição.
// "jaTreina": aluno que já treinava informa o horário real dele; só precisa estar na grade, mesmo que ocupado.
export function conferirVagas(config, outros, atuais, pedidos, { mostrarNomes = true, jaTreina = false } = {}) {
  const jaTinha = new Set((atuais || []).map(chaveHorario));
  const mapa = new Map(montarAgenda(config, outros).horarios.map((h) => [chaveHorario(h), h]));
  for (const h of pedidos) {
    const k = chaveHorario(h);
    const slot = mapa.get(k);
    const rotulo = `${DIAS[h.dia]} ${rotuloHora(h.hora)}`;
    if (!slot) {
      const msg = mostrarNomes ? `${rotulo} está fora dos seus horários de atendimento.` : `${rotulo} não está mais disponível. Escolha outro horário.`;
      throw Object.assign(new Error(msg), { codigo: 'fora' });
    }
    if (jaTinha.has(k)) continue;
    if (slot.compromisso && !jaTreina) {
      const msg = mostrarNomes ? `${rotulo} está reservado para você (${slot.compromisso}). Libere o horário na aba Agenda para colocar um aluno.` : `${rotulo} não está mais disponível. Escolha outro horário.`;
      throw Object.assign(new Error(msg), { codigo: 'ocupado' });
    }
    if (slot.livres <= 0 && !jaTreina) {
      const quem = slot.ocupantes.map((o) => o.nome.trim().split(/\s+/)[0]).join(', ');
      throw Object.assign(new Error(mostrarNomes ? `${rotulo} já está ocupado (${quem}).` : `${rotulo} acabou de ser preenchido. Escolha outro horário.`), { codigo: 'ocupado' });
    }
  }
}
