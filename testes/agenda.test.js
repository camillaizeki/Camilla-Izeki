// Agenda: grade de atendimento, horários livres, escolha no convite e troca de horário.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bancoFalso } from './banco-falso.js';
import { atenderApi } from '../src/api.js';
import { esquecerBanco } from '../lib/banco.js';
import { validarAgenda, montarAgenda, conferirVagas } from '../lib/agenda.js';
import { horariosDaGrade, rotuloHora, resumoHorarios, textoHorariosLivres } from '../public/js/agenda.js';

const GRADE = { duracao: 60, vagas: 1, dias: { 1: [['06:00', '09:00'], ['18:00', '20:00']], 3: [['06:00', '08:00']] } };

test('grade: períodos viram horários do tamanho da aula', () => {
  const g = validarAgenda(GRADE);
  assert.deepEqual(horariosDaGrade(g).map((h) => `${h.dia} ${h.hora}`), ['1 06:00', '1 07:00', '1 08:00', '1 18:00', '1 19:00', '3 06:00', '3 07:00']);
  // Aula de 45 min: o último horário precisa caber inteiro no período
  const curta = validarAgenda({ ...GRADE, duracao: 45, dias: { 2: [['07:00', '09:00']] } });
  assert.deepEqual(horariosDaGrade(curta).map((h) => h.hora), ['07:00', '07:45']);
  assert.equal(rotuloHora('07:00'), '7h');
  assert.equal(rotuloHora('07:45'), '7h45');
  assert.equal(resumoHorarios([{ dia: 3, hora: '07:00' }, { dia: 1, hora: '07:00' }, { dia: 5, hora: '18:00' }]), 'Seg e Qua 7h · Sex 18h');
});

test('grade: erros claros para o personal', () => {
  assert.throws(() => validarAgenda({ ...GRADE, duracao: 55 }), /duração/);
  assert.throws(() => validarAgenda({ ...GRADE, vagas: 0 }), /1 a 20/);
  assert.throws(() => validarAgenda({ ...GRADE, dias: {} }), /pelo menos um dia/);
  assert.throws(() => validarAgenda({ ...GRADE, dias: { 1: [['09:00', '08:00']] } }), /fim precisa ser depois/);
  assert.throws(() => validarAgenda({ ...GRADE, dias: { 1: [['06:00', '06:30']] } }), /menor que uma aula/);
  assert.throws(() => validarAgenda({ ...GRADE, dias: { 1: [['06:00', '10:00'], ['09:00', '12:00']] } }), /se sobrepõem/);
});

test('mapa da semana: ativo e pausa ocupam, novo guarda a vaga, inativo libera', () => {
  const g = validarAgenda({ ...GRADE, vagas: 2 });
  const alunos = [
    { id: 1, nome: 'Ana Souza', status: 'ativo', emPausa: false, horarios: [{ dia: 1, hora: '06:00' }] },
    { id: 2, nome: 'Bia Melo', status: 'ativo', emPausa: true, horarios: [{ dia: 1, hora: '06:00' }] },
    { id: 3, nome: 'Caio Reis', status: 'novo', horarios: [{ dia: 3, hora: '07:00' }] },
    { id: 4, nome: 'Duda Paz', status: 'inativo', horarios: [{ dia: 1, hora: '07:00' }] },
    { id: 5, nome: 'Edu Lins', status: 'ativo', emPausa: false, horarios: [{ dia: 5, hora: '10:00' }] },
    { id: 6, nome: 'Fê Dias', status: 'ativo', emPausa: false, horarios: [] },
  ];
  const m = montarAgenda(g, alunos);
  const seis = m.horarios.find((h) => h.dia === 1 && h.hora === '06:00');
  assert.equal(seis.livres, 0);
  assert.deepEqual(seis.ocupantes.map((o) => o.estado), ['ativo', 'pausa']);
  assert.equal(m.horarios.find((h) => h.dia === 3 && h.hora === '07:00').livres, 1);
  assert.equal(m.horarios.find((h) => h.dia === 1 && h.hora === '07:00').livres, 2, 'inativo não ocupa');
  assert.equal(m.vagas, 14);
  assert.equal(m.livres, 11);
  assert.deepEqual(m.fora.map((f) => `${f.dia} ${f.hora} ${f.ocupantes[0].nome}`), ['5 10:00 Edu Lins']);
  assert.deepEqual(m.semHorario.map((a) => a.nome), ['Fê Dias']);
});

test('vaga: horário cheio é recusado, o que o aluno já tinha continua valendo', () => {
  const g = validarAgenda(GRADE);
  const outros = [{ id: 1, nome: 'Ana Souza', status: 'ativo', horarios: [{ dia: 1, hora: '06:00' }] }];
  assert.throws(() => conferirVagas(g, outros, [], [{ dia: 1, hora: '06:00' }]), /ocupado \(Ana\)/);
  assert.throws(() => conferirVagas(g, outros, [], [{ dia: 1, hora: '06:00' }], { mostrarNomes: false }), (e) => !e.message.includes('Ana') && /acabou de ser preenchido/.test(e.message));
  assert.throws(() => conferirVagas(g, outros, [], [{ dia: 2, hora: '06:00' }]), /fora dos seus horários/);
  assert.doesNotThrow(() => conferirVagas(g, outros, [{ dia: 1, hora: '06:00' }], [{ dia: 1, hora: '06:00' }]));
  const texto = textoHorariosLivres([{ dia: 3, hora: '06:00' }, { dia: 1, hora: '18:00' }, { dia: 1, hora: '07:00' }], 'https://x/c/rafa');
  assert.match(texto, /Segunda: 7h, 18h\nQuarta: 6h/);
  assert.match(texto, /https:\/\/x\/c\/rafa/);
});

test('fluxo: personal monta a agenda, aluno escolhe no convite e o personal troca o horário', async () => {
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

  // Primeiro acesso: o link espera até o personal decidir sobre a agenda
  let r = await chamar('painel');
  assert.equal(r.corpo.agenda, null);
  assert.equal(r.corpo.personal.usaAgenda, null);
  cookie = '';
  assert.equal((await chamar('convite/rafa')).corpo.configurando, true);
  assert.equal((await chamar('convite/rafa', 'POST', { nome: 'X', whatsapp: '62900001111', aceite: true, tipo: 'novo', horarios: [] })).status, 423);
  // "Não uso agenda": o cadastro segue sem horário
  cookie = pessoal;
  await chamar('conta/agenda/uso', 'PUT', { usa: false });
  cookie = '';
  r = await chamar('convite/rafa');
  assert.equal(r.corpo.agenda, null);
  assert.equal(r.corpo.configurando, undefined);

  cookie = pessoal;
  assert.equal((await chamar('conta/agenda', 'PUT', { ...GRADE, duracao: 55 })).status, 400);
  r = await chamar('conta/agenda', 'PUT', GRADE);
  assert.equal(r.status, 200);
  r = await chamar('alunos', 'POST', { nome: 'Ana Souza', whatsapp: '62911112222', modo: 'mensal', valor: 25000, diaVenc: 5 });
  const ana = r.corpo.id;
  r = await chamar(`alunos/${ana}/horarios`, 'PUT', { horarios: [{ dia: 1, hora: '06:00' }, { dia: 3, hora: '06:00' }] });
  assert.equal(r.status, 200);

  // O convite mostra só os livres, sem nomes
  cookie = '';
  r = await chamar('convite/rafa');
  assert.equal(r.corpo.agenda.livres.length, 5);
  assert.ok(!r.corpo.agenda.livres.some((h) => h.dia === 1 && h.hora === '06:00'));
  assert.ok(!JSON.stringify(r.corpo.agenda).includes('Ana'));
  // Horário já ocupado: recusado sem dizer por quem, e nada é cadastrado
  r = await chamar('convite/rafa', 'POST', { nome: 'Bia Melo', whatsapp: '62933334444', aceite: true, tipo: 'novo', horarios: [{ dia: 1, hora: '06:00' }] });
  assert.equal(r.status, 409);
  assert.equal(r.corpo.codigo, 'ocupado');
  assert.ok(!r.corpo.erro.includes('Ana'));
  // O horário é obrigatório
  r = await chamar('convite/rafa', 'POST', { nome: 'Bia Melo', whatsapp: '62933334444', aceite: true, tipo: 'novo', horarios: [] });
  assert.equal(r.status, 400);
  assert.match(r.corpo.erro, /Escolha seu horário/);
  r = await chamar('convite/rafa', 'POST', { nome: 'Bia Melo', whatsapp: '62933334444', aceite: true, tipo: 'novo', horarios: [{ dia: 1, hora: '07:00' }, { dia: 3, hora: '07:00' }] });
  assert.equal(r.status, 200);
  // O cadastro novo já guarda a vaga
  assert.equal((await chamar('convite/rafa')).corpo.agenda.livres.length, 3);

  cookie = pessoal;
  r = await chamar('painel');
  const bia = r.corpo.alunos.find((x) => x.nome === 'Bia Melo');
  assert.equal(bia.status, 'novo');
  assert.equal(bia.jaTreina, false);
  assert.deepEqual(bia.horarios, [{ dia: 1, hora: '07:00' }, { dia: 3, hora: '07:00' }]);
  assert.equal(r.corpo.agenda.livres, 3);
  assert.equal(r.corpo.agenda.horarios.find((h) => h.dia === 1 && h.hora === '07:00').ocupantes[0].estado, 'novo');

  // Trocar Ana para um horário da Bia é recusado com o nome; para um livre, aceito
  r = await chamar(`alunos/${ana}/horarios`, 'PUT', { horarios: [{ dia: 1, hora: '07:00' }] });
  assert.equal(r.status, 409);
  assert.match(r.corpo.erro, /Segunda 7h já está ocupado \(Bia\)/);
  r = await chamar(`alunos/${ana}/horarios`, 'PUT', { horarios: [{ dia: 1, hora: '18:00' }] });
  assert.equal(r.status, 200);
  r = await chamar('painel');
  assert.equal(r.corpo.agenda.horarios.find((h) => h.dia === 1 && h.hora === '06:00').livres, 1, 'o horário antigo fica livre');

  // Nenhum horário antes ou depois do atendimento: nem o personal consegue marcar
  r = await chamar(`alunos/${ana}/horarios`, 'PUT', { horarios: [{ dia: 1, hora: '05:00' }] });
  assert.equal(r.status, 409);
  assert.match(r.corpo.erro, /fora dos seus horários de atendimento/);
  assert.equal((await chamar(`alunos/${ana}/horarios`, 'PUT', { horarios: [{ dia: 1, hora: '20:00' }] })).status, 409, 'depois do fim também não');

  // Encurtar o atendimento: o app mostra quem ficaria fora e só salva com a confirmação
  const menor = { ...GRADE, dias: { 1: [['06:00', '09:00']], 3: [['06:00', '08:00']] } };
  r = await chamar('conta/agenda', 'PUT', menor);
  assert.equal(r.status, 409);
  assert.equal(r.corpo.codigo, 'fora_da_grade');
  assert.deepEqual(r.corpo.afetados, [{ nome: 'Ana Souza', horarios: [{ dia: 1, hora: '18:00' }] }]);
  assert.equal((await chamar('painel')).corpo.personal.agenda.dias[1].length, 2, 'nada mudou sem a confirmação');
  r = await chamar('conta/agenda', 'PUT', { ...menor, tirarForaDaGrade: true });
  assert.equal(r.status, 200);
  assert.equal(r.corpo.removidos, 1);
  r = await chamar('painel');
  assert.equal(r.corpo.agenda.fora.length, 0);
  assert.ok(r.corpo.agenda.semHorario.some((x) => x.nome === 'Ana Souza'), 'a Ana volta para "sem horário"');
  // Um aluno que já tinha um horário fora também não consegue mantê-lo
  env.DB.sqlite.exec(`INSERT INTO horarios (aluno_id, dia, hora) VALUES (${ana}, 1, '18:00')`);
  assert.equal((await chamar(`alunos/${ana}/horarios`, 'PUT', { horarios: [{ dia: 1, hora: '18:00' }] })).status, 409);
  env.DB.sqlite.exec(`DELETE FROM horarios WHERE aluno_id = ${ana}`);

  // Aluno inativo libera a vaga; recusar um cadastro novo também
  await chamar(`alunos/${ana}`, 'PUT', { modo: 'mensal', valor: 25000, diaVenc: 5, status: 'inativo' });
  await chamar(`alunos/${bia.id}`, 'DELETE');
  r = await chamar('painel');
  assert.equal(r.corpo.agenda.fora.length, 0);
  assert.equal(r.corpo.agenda.livres, r.corpo.agenda.vagas);
  assert.equal((await chamar(`alunos/${ana}/horarios`, 'PUT', { horarios: [{ dia: 1, hora: '06:00' }] })).status, 400);

  // Desligar a agenda guarda a grade; religar volta com ela
  await chamar('conta/agenda/uso', 'PUT', { usa: false });
  r = await chamar('painel');
  assert.equal(r.corpo.agenda, null);
  assert.equal(r.corpo.personal.usaAgenda, false);
  assert.equal((await chamar('conta/agenda/uso', 'PUT', { usa: true })).status, 200);
  assert.ok((await chamar('painel')).corpo.agenda.horarios.length > 0);
  esquecerBanco();
});

test('convite: quem já treina marca o horário dele, mesmo ocupado; aluno novo só entra nos livres', async () => {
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
  await chamar('conta/agenda', 'PUT', { duracao: 60, vagas: 1, dias: { 1: [['06:00', '08:00']] } });
  const ana = (await chamar('alunos', 'POST', { nome: 'Ana Souza', whatsapp: '62911112222', modo: 'mensal', valor: 25000, diaVenc: 5 })).corpo.id;
  await chamar(`alunos/${ana}/horarios`, 'PUT', { horarios: [{ dia: 1, hora: '06:00' }] });

  cookie = '';
  let r = await chamar('convite/rafa');
  assert.equal(r.corpo.agenda.livres.length, 1, 'o novo vê só o livre');
  assert.equal(r.corpo.agenda.grade.length, 2, 'quem já treina vê todos os horários de atendimento');
  assert.ok(!JSON.stringify(r.corpo.agenda).includes('Ana'));
  // Quem já treina precisa marcar o horário
  r = await chamar('convite/rafa', 'POST', { nome: 'Caio Reis', whatsapp: '62955556666', aceite: true, tipo: 'ja_treina', horarios: [] });
  assert.equal(r.status, 400);
  assert.match(r.corpo.erro, /Marque os horários/);
  // Fora da grade não vale nem para quem já treina
  r = await chamar('convite/rafa', 'POST', { nome: 'Caio Reis', whatsapp: '62955556666', aceite: true, tipo: 'ja_treina', horarios: [{ dia: 2, hora: '06:00' }] });
  assert.equal(r.status, 409);
  // Já treina às 6h de segunda (onde a Ana está): entra, e o personal vê o conflito
  r = await chamar('convite/rafa', 'POST', { nome: 'Caio Reis', whatsapp: '62955556666', aceite: true, tipo: 'ja_treina', horarios: [{ dia: 1, hora: '06:00' }] });
  assert.equal(r.status, 200);
  // Aluno novo pega o último livre; o próximo, com a agenda cheia, se cadastra sem horário
  r = await chamar('convite/rafa', 'POST', { nome: 'Duda Paz', whatsapp: '62977778888', aceite: true, tipo: 'novo', horarios: [{ dia: 1, hora: '07:00' }] });
  assert.equal(r.status, 200);
  assert.equal((await chamar('convite/rafa')).corpo.agenda.livres.length, 0);
  r = await chamar('convite/rafa', 'POST', { nome: 'Edu Lins', whatsapp: '62999990000', aceite: true, tipo: 'novo', horarios: [] });
  assert.equal(r.status, 200);

  cookie = pessoal;
  r = await chamar('painel');
  const caio = r.corpo.alunos.find((x) => x.nome === 'Caio Reis');
  assert.equal(caio.jaTreina, true);
  assert.deepEqual(r.corpo.agenda.conflitos.map((c) => `${c.dia} ${c.hora} ${c.ocupantes.length}`), ['1 06:00 2']);
  assert.equal(r.corpo.agenda.livres, 0);
  // O personal resolve trocando o Caio de horário (para um que ele libera da Duda, por exemplo, recusando o cadastro)
  await chamar(`alunos/${r.corpo.alunos.find((x) => x.nome === 'Duda Paz').id}`, 'DELETE');
  assert.equal((await chamar(`alunos/${caio.id}/horarios`, 'PUT', { horarios: [{ dia: 1, hora: '07:00' }] })).status, 200);
  r = await chamar('painel');
  assert.equal(r.corpo.agenda.conflitos.length, 0);
  esquecerBanco();
});
