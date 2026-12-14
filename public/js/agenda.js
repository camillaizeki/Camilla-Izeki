// Agenda do personal: regras usadas no celular e no servidor (o servidor importa este arquivo).
// A grade é semanal: em cada dia, um ou mais períodos de atendimento (ex.: 06:00 às 12:00),
// divididos em horários do tamanho da aula, e horários avulsos ("quebrados", ex.: 07:30 em outro local).
// Cada horário recebe até "vagas" alunos. Horário com compromisso do personal não recebe aluno.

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
  const horas = new Set();
  for (const [ini, fim] of config?.dias?.[dia] || []) {
    for (let m = minutos(ini); m + config.duracao <= minutos(fim); m += config.duracao) horas.add(paraHora(m));
  }
  for (const h of config?.avulsos?.[dia] || []) horas.add(h);
  return [...horas].sort().map((hora) => ({ dia, hora }));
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

// Faixas do dia usadas no cartão de ocupação. Cada uma vai do fim da anterior (ou 00:00) até "ate".
export const FAIXAS_PADRAO = [
  { nome: 'Manhã', ate: '12:00' },
  { nome: 'Almoço', ate: '14:00' },
  { nome: 'Tarde', ate: '18:00' },
  { nome: 'Noite', ate: '24:00' },
];
export const faixasDa = (config) => (Array.isArray(config?.faixas) && config.faixas.length ? config.faixas : FAIXAS_PADRAO);

// Nome curto de cada aluno na grade: o primeiro nome; quem divide o primeiro nome com outro ganha a inicial
// do último sobrenome ("Ana C." e "Ana R."). Entrada: [{ id, nome }]. Saída: Map id -> nome curto.
export function nomesCurtos(lista) {
  const partes = new Map(lista.map((a) => [a.id, String(a.nome || '').trim().split(/\s+/)]));
  const contagem = new Map();
  for (const [, p] of partes) contagem.set(p[0].toLowerCase(), (contagem.get(p[0].toLowerCase()) || 0) + 1);
  return new Map([...partes].map(([id, p]) => [id, contagem.get(p[0].toLowerCase()) > 1 && p.length > 1 ? `${p[0]} ${p[p.length - 1][0].toUpperCase()}.` : p[0]]));
}

// O que a célula mostra: o compromisso, "livre", um nome, a dupla ou o primeiro nome e quantos mais.
// "vagaSobrando": escreve "· 1 vaga" ao lado de um aluno sozinho (na imagem e na planilha; no mapa do celular
// a cor "Com vaga" já diz isso e a célula é estreita).
export function textoDaCelula(h, curtos, { vagaSobrando = true } = {}) {
  const nome = (o) => curtos?.get(o.id) || String(o.nome || '').trim().split(/\s+/)[0];
  const n = h.ocupantes.length;
  if (h.compromisso) return n ? `${h.compromisso} · ${nome(h.ocupantes[0])}${n > 1 ? ` +${n - 1}` : ''}` : h.compromisso;
  if (!n) return 'livre';
  if (n === 1) return h.livres > 0 && vagaSobrando ? `${nome(h.ocupantes[0])} · ${h.livres} ${h.livres === 1 ? 'vaga' : 'vagas'}` : nome(h.ocupantes[0]);
  if (n === 2) return `${nome(h.ocupantes[0])} / ${nome(h.ocupantes[1])}`;
  return `${nome(h.ocupantes[0])} +${n - 1}`;
}

const pct = (parte, todo) => (todo ? Math.round((parte / todo) * 100) : 0);

// Ocupação da semana a partir do mapa montado (montarAgenda). Compromissos não contam como vaga.
// Saída: { vagas, ocupadas, pct, porDia: [{ dia, vagas, ocupadas, pct }], porFaixa: [{ nome, de, ate, vagas, ocupadas, pct }],
//          janelas: [{ dia, de, ate, horarios }], pausa: { horarios, alunos } }
export function resumoOcupacao(agenda, config) {
  const comVaga = agenda.horarios.filter((h) => !h.compromisso);
  const somar = (lista) => {
    const vagas = lista.reduce((t, h) => t + h.vagas, 0);
    const ocupadas = lista.reduce((t, h) => t + (h.vagas - h.livres), 0);
    return { vagas, ocupadas, pct: pct(ocupadas, vagas) };
  };
  const porDia = ORDEM_DIAS.map((dia) => ({ dia, ...somar(comVaga.filter((h) => h.dia === dia)) })).filter((x) => x.vagas > 0);
  let de = 0;
  const porFaixa = faixasDa(config).map((f) => {
    const ate = minutos(f.ate);
    const faixa = { nome: f.nome, de: paraHora(de), ate: f.ate, ...somar(comVaga.filter((h) => minutos(h.hora) >= de && minutos(h.hora) < ate)) };
    de = ate;
    return faixa;
  }).filter((x) => x.vagas > 0);
  // Janelas: horários vazios (sem aluno e sem compromisso) seguidos, em que um começa quando o outro termina.
  const janelas = [];
  for (const dia of ORDEM_DIAS) {
    let atual = null;
    for (const h of agenda.horarios.filter((x) => x.dia === dia)) {
      const vazio = !h.compromisso && !h.ocupantes.length;
      if (vazio && atual && minutos(h.hora) === minutos(atual.ate)) {
        atual.ate = paraHora(minutos(h.hora) + config.duracao);
        atual.horarios += 1;
        continue;
      }
      if (atual && atual.horarios >= 2) janelas.push(atual);
      atual = vazio ? { dia, de: h.hora, ate: paraHora(minutos(h.hora) + config.duracao), horarios: 1 } : null;
    }
    if (atual && atual.horarios >= 2) janelas.push(atual);
  }
  janelas.sort((a, b) => b.horarios - a.horarios || ORDEM_DIAS.indexOf(a.dia) - ORDEM_DIAS.indexOf(b.dia) || (a.de < b.de ? -1 : 1));
  const emPausa = agenda.horarios.flatMap((h) => h.ocupantes.filter((o) => o.estado === 'pausa'));
  return {
    ...somar(comVaga),
    porDia,
    porFaixa,
    janelas: janelas.slice(0, 3),
    pausa: { horarios: emPausa.length, alunos: new Set(emPausa.map((o) => o.id)).size },
  };
}
