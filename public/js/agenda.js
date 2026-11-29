// Agenda do personal: regras usadas no celular e no servidor (o servidor importa este arquivo).
// A grade é semanal: em cada dia, um ou mais períodos de atendimento (ex.: 06:00 às 12:00),
// divididos em horários do tamanho da aula. Cada horário recebe até "vagas" alunos.

export const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
export const DIAS_CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const ORDEM_DIAS = [1, 2, 3, 4, 5, 6, 0]; // a semana começa na segunda
export const DURACOES = [30, 40, 45, 50, 60, 75, 90];

export const minutos = (hora) => {
  const [h, m] = String(hora).split(':').map(Number);
  return h * 60 + m;
};
export const paraHora = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
// "07:00" vira "7h" e "07:30" vira "7h30".
export const rotuloHora = (hora) => {
  const [h, m] = String(hora).split(':');
  return `${Number(h)}h${m === '00' ? '' : m}`;
};
export const chaveHorario = (x) => `${x.dia}-${x.hora}`;
export const rotuloHorario = (x, curto = true) => `${(curto ? DIAS_CURTOS : DIAS)[x.dia]} ${rotuloHora(x.hora)}`;

// Horários de um dia da grade, em ordem.
export function horariosDoDia(config, dia) {
  const saida = [];
  for (const [ini, fim] of config?.dias?.[dia] || []) {
    for (let m = minutos(ini); m + config.duracao <= minutos(fim); m += config.duracao) saida.push({ dia, hora: paraHora(m) });
  }
  return saida.sort((a, b) => (a.hora < b.hora ? -1 : 1));
}

// Todos os horários da semana, de segunda a domingo.
export function horariosDaGrade(config) {
  return ORDEM_DIAS.flatMap((dia) => horariosDoDia(config, dia));
}

// Ordem de exibição: segunda primeiro, depois a hora.
export function ordenarHorarios(lista) {
  const pos = (d) => ORDEM_DIAS.indexOf(d);
  return [...lista].sort((a, b) => pos(a.dia) - pos(b.dia) || (a.hora < b.hora ? -1 : a.hora > b.hora ? 1 : 0));
}

// "Seg e Qua 7h · Sex 18h": horários de um aluno em uma linha, juntando os dias com a mesma hora.
export function resumoHorarios(lista) {
  if (!lista?.length) return '';
  const porHora = new Map();
  for (const x of ordenarHorarios(lista)) {
    if (!porHora.has(x.hora)) porHora.set(x.hora, []);
    porHora.get(x.hora).push(DIAS_CURTOS[x.dia]);
  }
  const juntar = (dias) => (dias.length === 1 ? dias[0] : dias.slice(0, -1).join(', ') + ' e ' + dias[dias.length - 1]);
  return [...porHora].map(([hora, dias]) => `${juntar(dias)} ${rotuloHora(hora)}`).join(' · ');
}

// Mensagem pronta para mandar a quem quer contratar: só os horários livres, dia a dia.
export function textoHorariosLivres(livres, linkConvite = '') {
  const linhas = ORDEM_DIAS.map((dia) => {
    const horas = livres.filter((x) => x.dia === dia).sort((a, b) => (a.hora < b.hora ? -1 : 1)).map((x) => rotuloHora(x.hora));
    return horas.length ? `${DIAS[dia]}: ${horas.join(', ')}` : null;
  }).filter(Boolean);
  if (!linhas.length) return 'Oi! No momento todos os meus horários estão preenchidos. Assim que abrir uma vaga, te aviso.';
  return [
    'Oi! Estes são meus horários livres para treinar comigo:',
    '',
    ...linhas,
    '',
    linkConvite ? `Para garantir o seu, faça o cadastro e escolha o horário por aqui: ${linkConvite}` : 'Qual fica melhor para você?',
  ].join('\n');
}
