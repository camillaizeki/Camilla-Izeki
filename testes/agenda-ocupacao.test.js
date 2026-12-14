// Agenda: horários avulsos ("quebrados"), compromissos do personal, nomes na grade e ocupação da semana.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bancoFalso } from './banco-falso.js';
import { atenderApi } from '../src/api.js';
import { esquecerBanco } from '../lib/banco.js';
import { validarAgenda, montarAgenda, conferirVagas, validarCompromissos, validarFaixas, compromissosFora } from '../lib/agenda.js';
import { horariosDaGrade, nomesCurtos, textoDaCelula, resumoOcupacao, FAIXAS_PADRAO } from '../public/js/agenda.js';

const lista = (g) => horariosDaGrade(g).map((h) => `${h.dia} ${h.hora}`);

test('horários avulsos: entram na grade junto dos períodos, sem se sobrepor', () => {
  // Segunda de hora em hora; terça com aulas às 6h30, 7h30 e 8h30 (outro local) e um avulso num dia sem período
  const g = validarAgenda({
    duracao: 60, vagas: 1,
    dias: { 1: [['06:00', '09:00']], 2: [['05:00', '06:00']] },
    avulsos: { 2: ['08:30', '06:30', '07:30', '06:30'], 6: ['09:15'] },
  });
  assert.deepEqual(g.avulsos, { 2: ['06:30', '07:30', '08:30'], 6: ['09:15'] }, 'ordenados e sem repetidos');
  assert.deepEqual(lista(g), ['1 06:00', '1 07:00', '1 08:00', '2 05:00', '2 06:30', '2 07:30', '2 08:30', '6 09:15']);
  // Um dia só com avulsos conta como dia de atendimento
  assert.deepEqual(lista(validarAgenda({ duracao: 45, vagas: 1, dias: {}, avulsos: { 3: ['07:10'] } })), ['3 07:10']);
  // Grade sem avulsos continua igual (o JSON salvo de quem já usa não muda)
  assert.deepEqual(validarAgenda({ duracao: 60, vagas: 1, dias: { 1: [['06:00', '08:00']] } }), { duracao: 60, vagas: 1, dias: { 1: [['06:00', '08:00']] } });
});

test('horários avulsos: erros claros', () => {
  const base = { duracao: 60, vagas: 1, dias: { 1: [['06:00', '09:00']] } };
  assert.throws(() => validarAgenda({ ...base, avulsos: { 1: ['07:30'] } }), /Segunda: a aula das 7h30 começa antes de terminar a das 7h \(aulas de 60 min\)/);
  assert.throws(() => validarAgenda({ ...base, avulsos: { 2: ['07:00', '07:45'] } }), /começa antes de terminar/);
  assert.throws(() => validarAgenda({ ...base, avulsos: { 2: ['7:00'] } }), /confira os horários avulsos/);
  assert.throws(() => validarAgenda({ ...base, avulsos: { 2: ['23:30'] } }), /termina depois da meia-noite/);
  assert.throws(() => validarAgenda({ ...base, avulsos: { 2: Array.from({ length: 17 }, (_, i) => `0${i % 10}:0${i % 7}`) } }), /no máximo 16/);
  assert.doesNotThrow(() => validarAgenda({ ...base, avulsos: { 1: ['09:00', '10:30'] } }), 'logo depois do período vale');
});

test('compromissos: validados contra a grade e fora das vagas', () => {
  const g = validarAgenda({ duracao: 60, vagas: 2, dias: { 1: [['06:00', '09:00']], 3: [['06:00', '08:00']] } });
  assert.deepEqual(
    validarCompromissos(g, [{ dia: 3, hora: '07:00', nome: '  Meu   treino ' }, { dia: 1, hora: '08:00', nome: 'Aula em grupo' }, { dia: 1, hora: '08:00', nome: 'Aula em grupo' }]),
    [{ dia: 1, hora: '08:00', nome: 'Aula em grupo' }, { dia: 3, hora: '07:00', nome: 'Meu treino' }]
  );
  assert.throws(() => validarCompromissos(g, [{ dia: 1, hora: '10:00', nome: 'X' }]), /fora dos seus horários/);
  assert.throws(() => validarCompromissos(g, [{ dia: 1, hora: '06:00', nome: ' ' }]), /Dê um nome/);
  assert.throws(() => validarCompromissos(g, [{ dia: 1, hora: '06:00', nome: 'x'.repeat(21) }]), /até 20 caracteres/);
  assert.throws(() => validarCompromissos(g, 'nada'), /Confira/);

  const comCompromisso = { ...g, compromissos: [{ dia: 1, hora: '08:00', nome: 'Aula em grupo' }] };
  const alunos = [
    { id: 1, nome: 'Ana Souza', status: 'ativo', horarios: [{ dia: 1, hora: '06:00' }] },
    { id: 2, nome: 'Caio Reis', status: 'ativo', horarios: [{ dia: 3, hora: '07:00' }] },
  ];
  const m = montarAgenda({ ...comCompromisso, compromissos: [...comCompromisso.compromissos, { dia: 3, hora: '07:00', nome: 'Meu treino' }] }, alunos);
  const flex = m.horarios.find((h) => h.dia === 1 && h.hora === '08:00');
  assert.equal(flex.compromisso, 'Aula em grupo');
  assert.equal(flex.vagas, 0);
  assert.equal(flex.livres, 0);
  assert.equal(m.vagas, 5 * 2 - 2 * 2, 'compromissos não contam como vaga');
  assert.deepEqual(m.conflitos.map((c) => `${c.dia} ${c.hora}`), ['3 07:00'], 'aluno em horário reservado vira conflito');

  // O personal não coloca aluno em horário reservado; quem já treina (convite) pode marcar, e vira conflito
  assert.throws(() => conferirVagas(comCompromisso, [], [], [{ dia: 1, hora: '08:00' }]), /reservado para você \(Aula em grupo\)/);
  assert.throws(() => conferirVagas(comCompromisso, [], [], [{ dia: 1, hora: '08:00' }], { mostrarNomes: false }), (e) => !e.message.includes('Aula em grupo'));
  assert.doesNotThrow(() => conferirVagas(comCompromisso, [], [], [{ dia: 1, hora: '08:00' }], { mostrarNomes: false, jaTreina: true }));
  // Encurtar a grade: compromisso que fica de fora é listado
  const menor = validarAgenda({ duracao: 60, vagas: 2, dias: { 1: [['06:00', '08:00']] } });
  assert.deepEqual(compromissosFora(menor, comCompromisso.compromissos), [{ dia: 1, hora: '08:00', nome: 'Aula em grupo' }]);
});

test('faixas do dia: de 2 a 6, em ordem, a última até o fim do dia', () => {
  assert.deepEqual(validarFaixas([{ nome: 'Cedo', ate: '09:00' }, { nome: 'Resto', ate: '10:00' }]), [{ nome: 'Cedo', ate: '09:00' }, { nome: 'Resto', ate: '24:00' }]);
  assert.deepEqual(validarFaixas(FAIXAS_PADRAO), FAIXAS_PADRAO);
  assert.throws(() => validarFaixas([{ nome: 'Só', ate: '24:00' }]), /de 2 a 6/);
  assert.throws(() => validarFaixas([{ nome: 'A', ate: '12:00' }, { nome: 'B', ate: '10:00' }, { nome: 'C' }]), /"B" precisa terminar depois/);
  assert.throws(() => validarFaixas([{ nome: '', ate: '12:00' }, { nome: 'B' }]), /Dê um nome/);
  assert.throws(() => validarFaixas([{ nome: 'A', ate: '12h' }, { nome: 'B' }]), /Confira até que horas vai "A"/);
});

test('nomes na célula: dupla, turma, vaga sobrando e primeiro nome repetido', () => {
  const curtos = nomesCurtos([{ id: 1, nome: 'Ana Costa' }, { id: 2, nome: 'ana Ribeiro Lima' }, { id: 3, nome: 'Darlan' }, { id: 4, nome: 'Lia Melo' }]);
  assert.equal(curtos.get(1), 'Ana C.');
  assert.equal(curtos.get(2), 'ana L.');
  assert.equal(curtos.get(3), 'Darlan');
  const o = (id, nome) => ({ id, nome, estado: 'ativo' });
  assert.equal(textoDaCelula({ vagas: 1, livres: 1, ocupantes: [] }, curtos), 'livre');
  assert.equal(textoDaCelula({ vagas: 1, livres: 0, ocupantes: [o(4, 'Lia Melo')] }, curtos), 'Lia');
  assert.equal(textoDaCelula({ vagas: 2, livres: 0, ocupantes: [o(4, 'Lia Melo'), o(3, 'Darlan')] }, curtos), 'Lia / Darlan');
  assert.equal(textoDaCelula({ vagas: 2, livres: 1, ocupantes: [o(4, 'Lia Melo')] }, curtos), 'Lia · 1 vaga');
  assert.equal(textoDaCelula({ vagas: 2, livres: 1, ocupantes: [o(4, 'Lia Melo')] }, curtos, { vagaSobrando: false }), 'Lia', 'no mapa do celular, só o nome');
  assert.equal(textoDaCelula({ vagas: 4, livres: 1, ocupantes: [o(4, 'Lia Melo'), o(3, 'Darlan'), o(1, 'Ana Costa')] }, curtos), 'Lia +2');
  assert.equal(textoDaCelula({ vagas: 1, livres: 0, excedente: true, ocupantes: [o(1, 'Ana Costa'), o(2, 'Ana Ribeiro Lima')] }, curtos), 'Ana C. / ana L.');
  assert.equal(textoDaCelula({ compromisso: 'Aula em grupo', vagas: 0, livres: 0, ocupantes: [] }, curtos), 'Aula em grupo');
  assert.equal(textoDaCelula({ compromisso: 'Aula em grupo', vagas: 0, livres: 0, ocupantes: [o(3, 'Darlan')] }, curtos), 'Aula em grupo · Darlan');
});

test('ocupação: semana, dias, faixas, janelas livres e vagas presas por pausa', () => {
  const g = {
    ...validarAgenda({ duracao: 60, vagas: 1, dias: { 1: [['06:00', '10:00'], ['18:00', '20:00']], 3: [['12:00', '14:00']] } }),
    compromissos: [{ dia: 1, hora: '09:00', nome: 'Meu treino' }],
  };
  const alunos = [
    { id: 1, nome: 'Ana', status: 'ativo', horarios: [{ dia: 1, hora: '06:00' }, { dia: 1, hora: '18:00' }] },
    { id: 2, nome: 'Bia', status: 'ativo', emPausa: true, horarios: [{ dia: 3, hora: '12:00' }] },
  ];
  const o = resumoOcupacao(montarAgenda(g, alunos), g);
  // 8 horários na grade, 1 compromisso: 7 vagas, 3 ocupadas
  assert.equal(o.vagas, 7);
  assert.equal(o.ocupadas, 3);
  assert.equal(o.pct, 43);
  assert.deepEqual(o.porDia.map((d) => `${d.dia}:${d.ocupadas}/${d.vagas}`), ['1:2/5', '3:1/2']);
  assert.deepEqual(o.porFaixa.map((f) => `${f.nome}:${f.ocupadas}/${f.vagas}`), ['Manhã:1/3', 'Almoço:1/2', 'Noite:1/2'], 'faixa sem atendimento some');
  // Seg 7h–9h livre (o compromisso das 9h quebra a janela); Seg 19h sozinho não é janela
  assert.deepEqual(o.janelas, [{ dia: 1, de: '07:00', ate: '09:00', horarios: 2 }]);
  assert.deepEqual(o.pausa, { horarios: 1, alunos: 1 });
  // Faixas do personal
  const proprias = resumoOcupacao(montarAgenda({ ...g, faixas: [{ nome: 'Cedo', ate: '10:00' }, { nome: 'Depois', ate: '24:00' }] }, alunos), { ...g, faixas: [{ nome: 'Cedo', ate: '10:00' }, { nome: 'Depois', ate: '24:00' }] });
  assert.deepEqual(proprias.porFaixa.map((f) => `${f.nome} ${f.de}-${f.ate}:${f.ocupadas}/${f.vagas}`), ['Cedo 00:00-10:00:1/3', 'Depois 10:00-24:00:2/4']);
});

test('fluxo: avulsos, compromissos e faixas pela API, sem perder nada ao mudar a grade', async () => {
  esquecerBanco();
  const env = { DB: bancoFalso() };
  let cookie = '';
  const chamar = async (caminho, metodo = 'GET', dados) => {
    const url = 'https://renova.exemplo/api/' + caminho;
    const r = await atenderApi(new Request(url, { method: metodo, headers: { 'content-type': 'application/json', cookie }, body: dados ? JSON.stringify(dados) : undefined }), env, caminho.split('/'));
    const c = r.headers.get('set-cookie');
    if (c) cookie = c.split(';')[0];
    return { status: r.status, corpo: await r.json() };
  };
  await chamar('conta/criar', 'POST', { nome: 'Rafa Lima', email: 'rafa@exemplo.com', senha: 'senha-forte-1', slug: 'rafa', aceiteTermos: true });
  const pessoal = cookie;
  // Antes de montar a agenda não há onde reservar
  assert.equal((await chamar('conta/agenda/compromissos', 'PUT', { compromissos: [] })).status, 400);

  const grade = { duracao: 60, vagas: 1, dias: { 1: [['06:00', '09:00']] }, avulsos: { 2: ['06:30', '07:30'] } };
  assert.equal((await chamar('conta/agenda', 'PUT', { ...grade, avulsos: { 1: ['06:30'] } })).status, 400, 'sobreposição recusada');
  let r = await chamar('conta/agenda', 'PUT', grade);
  assert.equal(r.status, 200);
  r = await chamar('painel');
  assert.deepEqual(r.corpo.agenda.horarios.map((h) => `${h.dia} ${h.hora}`), ['1 06:00', '1 07:00', '1 08:00', '2 06:30', '2 07:30']);

  const ana = (await chamar('alunos', 'POST', { nome: 'Ana Souza', whatsapp: '62911112222', modo: 'mensal', valor: 25000, diaVenc: 5 })).corpo.id;
  assert.equal((await chamar(`alunos/${ana}/horarios`, 'PUT', { horarios: [{ dia: 2, hora: '07:30' }] })).status, 200, 'aluno no horário avulso');

  // Compromisso só em horário sem aluno
  r = await chamar('conta/agenda/compromissos', 'PUT', { compromissos: [{ dia: 2, hora: '07:30', nome: 'Aula em grupo' }] });
  assert.equal(r.status, 409);
  assert.match(r.corpo.erro, /tem aluno \(Ana\)/);
  r = await chamar('conta/agenda/compromissos', 'PUT', { compromissos: [{ dia: 1, hora: '08:00', nome: 'Aula em grupo' }, { dia: 2, hora: '06:30', nome: 'Aula em grupo' }] });
  assert.equal(r.status, 200);
  r = await chamar('painel');
  assert.equal(r.corpo.agenda.vagas, 3);
  assert.equal(r.corpo.agenda.livres, 2);
  assert.equal(r.corpo.agenda.horarios.find((h) => h.dia === 1 && h.hora === '08:00').compromisso, 'Aula em grupo');
  // O personal não coloca aluno no compromisso
  r = await chamar(`alunos/${ana}/horarios`, 'PUT', { horarios: [{ dia: 1, hora: '08:00' }] });
  assert.equal(r.status, 409);
  assert.match(r.corpo.erro, /reservado para você \(Aula em grupo\)/);

  // Convite: o compromisso some dos livres e o nome não aparece; aluno novo não consegue marcar
  cookie = '';
  r = await chamar('convite/rafa');
  assert.deepEqual(r.corpo.agenda.livres.map((h) => `${h.dia} ${h.hora}`), ['1 06:00', '1 07:00']);
  assert.ok(!JSON.stringify(r.corpo).includes('Aula em grupo'));
  r = await chamar('convite/rafa', 'POST', { nome: 'Bia Melo', whatsapp: '62933334444', aceite: true, tipo: 'novo', horarios: [{ dia: 1, hora: '08:00' }] });
  assert.equal(r.status, 409);
  assert.ok(!r.corpo.erro.includes('Aula em grupo'));
  // Quem já treina marca o horário real dele, mesmo reservado: vira conflito para o personal resolver
  r = await chamar('convite/rafa', 'POST', { nome: 'Caio Reis', whatsapp: '62955556666', aceite: true, tipo: 'ja_treina', horarios: [{ dia: 1, hora: '08:00' }] });
  assert.equal(r.status, 200);
  cookie = pessoal;
  r = await chamar('painel');
  assert.deepEqual(r.corpo.agenda.conflitos.map((c) => `${c.dia} ${c.hora}`), ['1 08:00']);

  // Faixas do personal ficam guardadas na grade
  assert.equal((await chamar('conta/agenda/faixas', 'PUT', { faixas: [{ nome: 'Só', ate: '10:00' }] })).status, 400);
  r = await chamar('conta/agenda/faixas', 'PUT', { faixas: [{ nome: 'Academia', ate: '07:00' }, { nome: 'Condomínio' }] });
  assert.equal(r.status, 200);
  assert.deepEqual(r.corpo.agenda.faixas, [{ nome: 'Academia', ate: '07:00' }, { nome: 'Condomínio', ate: '24:00' }]);

  // Mudar a grade mantém compromissos e faixas; o que fica fora é listado e só sai com a confirmação
  r = await chamar('conta/agenda', 'PUT', { ...grade, vagas: 2, compromissos: [], faixas: null });
  assert.equal(r.status, 200);
  assert.equal(r.corpo.agenda.compromissos.length, 2, 'a rota da grade não apaga compromissos');
  assert.equal(r.corpo.agenda.faixas.length, 2);
  const semTerca = { duracao: 60, vagas: 2, dias: { 1: [['06:00', '09:00']] } };
  r = await chamar('conta/agenda', 'PUT', semTerca);
  assert.equal(r.status, 409);
  assert.deepEqual(r.corpo.compromissos, [{ dia: 2, hora: '06:30', nome: 'Aula em grupo' }]);
  assert.deepEqual(r.corpo.afetados.map((a) => a.nome), ['Ana Souza']);
  r = await chamar('conta/agenda', 'PUT', { ...semTerca, tirarForaDaGrade: true });
  assert.equal(r.status, 200);
  assert.deepEqual(r.corpo.agenda.compromissos, [{ dia: 1, hora: '08:00', nome: 'Aula em grupo' }]);
  // Liberar tudo
  r = await chamar('conta/agenda/compromissos', 'PUT', { compromissos: [] });
  assert.equal(r.status, 200);
  assert.equal(r.corpo.agenda.compromissos, undefined);
  esquecerBanco();
});

test('grade no celular: todos os problemas, cada um no seu dia', async () => {
  const { problemasDaAgenda, periodosDosHorarios } = await import('../public/js/agenda.js');
  const r = problemasDaAgenda({
    duracao: 60, vagas: 1,
    dias: { 1: [['06:00', '09:00']], 3: [['09:00', '08:00']] },
    avulsos: { 2: ['06:30', '07:00'], 4: ['07:30'] },
  });
  assert.deepEqual(r.problemas.map((p) => p.dia), [2, 3], 'segunda e quinta estão certas');
  assert.match(r.problemas[0].msg, /^Terça: a aula das 7h começa antes de terminar a das 6h30/);
  assert.match(r.problemas[1].msg, /^Quarta: o fim precisa ser depois do início/);
  assert.deepEqual(Object.keys(r.agenda.dias), ['1'], 'dia com problema fica fora da grade normalizada');
  assert.deepEqual(problemasDaAgenda({ duracao: 55, vagas: 1, dias: {} }).problemas, [{ dia: null, msg: 'Escolha a duração da aula.' }]);
  assert.deepEqual(problemasDaAgenda({ duracao: 60, vagas: 1, dias: {} }).problemas, [{ dia: null, msg: 'Ligue pelo menos um dia de atendimento.' }]);
  // O servidor usa a primeira mensagem
  assert.throws(() => validarAgenda({ duracao: 60, vagas: 1, dias: { 3: [['09:00', '08:00']] }, avulsos: { 2: ['06:30', '07:00'] } }), /^Error: Terça:/);

  // Horários quebrados que viram períodos em sequência
  assert.deepEqual(periodosDosHorarios(['08:30', '06:30', '07:30', '17:00', '18:00'], 60), [['06:30', '09:30'], ['17:00', '19:00']]);
  assert.deepEqual(periodosDosHorarios(['06:00', '07:10', '08:20', '09:30', '10:40'], 60), null, 'mais de 4 trechos não cabe');
  assert.equal(periodosDosHorarios(['23:00'], 60), null, 'aula até a meia-noite não vira período');
  assert.equal(periodosDosHorarios([], 60), null);
});
