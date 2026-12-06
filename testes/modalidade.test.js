// Presencial e online: aluno online fica fora da agenda; o resto das regras vale igual.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bancoFalso } from './banco-falso.js';
import { atenderApi } from '../src/api.js';
import { esquecerBanco } from '../lib/banco.js';

const GRADE = { duracao: 60, vagas: 1, dias: { 1: [['06:00', '08:00']] } };

function cliente(env) {
  let cookie = '';
  const chamar = async (caminho, metodo = 'GET', dados) => {
    const url = 'https://renova.exemplo/api/' + caminho;
    const r = await atenderApi(new Request(url, { method: metodo, headers: { 'content-type': 'application/json', cookie }, body: dados ? JSON.stringify(dados) : undefined }), env, caminho.split('/'));
    const c = r.headers.get('set-cookie');
    if (c) cookie = c.split(';')[0];
    return { status: r.status, corpo: await r.json() };
  };
  return { chamar, sair: () => { const c = cookie; cookie = ''; return c; }, entrar: (c) => { cookie = c; } };
}

test('personal que atende os dois: cadastro, agenda e financeiro separados', async () => {
  esquecerBanco();
  const env = { DB: bancoFalso() };
  const { chamar, sair, entrar } = cliente(env);
  await chamar('conta/criar', 'POST', { nome: 'Rafa Lima', email: 'rafa@exemplo.com', senha: 'senha-forte-1', slug: 'rafa', aceiteTermos: true });
  let r = await chamar('painel');
  assert.equal(r.corpo.personal.modalidades, 'presencial', 'quem já usa o app segue presencial');
  assert.equal(r.corpo.personal.modalidadesDecidida, false);
  assert.equal((await chamar('conta/modalidades', 'PUT', { modalidades: 'qualquer' })).status, 400);
  await chamar('conta/modalidades', 'PUT', { modalidades: 'ambos' });
  await chamar('conta/agenda', 'PUT', GRADE);

  // Cadastro pelo personal: online não segue para a agenda e não aceita horário
  const ana = (await chamar('alunos', 'POST', { nome: 'Ana Souza', whatsapp: '62911112222', modo: 'mensal', valor: 30000, diaVenc: 5, modalidade: 'online' })).corpo.id;
  const bia = (await chamar('alunos', 'POST', { nome: 'Bia Melo', whatsapp: '62933334444', modo: 'mensal', valor: 20000, diaVenc: 5 })).corpo.id;
  r = await chamar(`alunos/${ana}/horarios`, 'PUT', { horarios: [{ dia: 1, hora: '06:00' }] });
  assert.equal(r.status, 400);
  assert.match(r.corpo.erro, /online não tem horário/);
  assert.equal((await chamar(`alunos/${bia}/horarios`, 'PUT', { horarios: [{ dia: 1, hora: '06:00' }] })).status, 200);

  r = await chamar('painel');
  const porNome = Object.fromEntries(r.corpo.alunos.map((a) => [a.nome, a]));
  assert.equal(porNome['Ana Souza'].modalidade, 'online');
  assert.equal(porNome['Bia Melo'].modalidade, 'presencial');
  assert.deepEqual(r.corpo.agenda.semHorario, [], 'online não aparece como "sem horário"');
  assert.equal(r.corpo.agenda.livres, 1);
  // Financeiro separado: o previsto de cada modalidade sai do valor de cada aluno
  const pm = r.corpo.financeiro.porModalidade;
  assert.equal(pm.online.meses[r.corpo.financeiro.atual].previsto, 30000);
  assert.equal(pm.presencial.meses[r.corpo.financeiro.atual].previsto, 20000);
  assert.equal(pm.online.ativos, 1);

  // Passar a Bia para online libera o horário dela
  await chamar(`alunos/${bia}`, 'PUT', { modo: 'mensal', valor: 20000, diaVenc: 5, modalidade: 'online' });
  r = await chamar('painel');
  assert.equal(r.corpo.agenda.livres, 2);
  assert.deepEqual(r.corpo.alunos.find((a) => a.id === bia).horarios, []);
  // Editar sem mandar a modalidade mantém a atual
  await chamar(`alunos/${bia}`, 'PUT', { modo: 'mensal', valor: 21000, diaVenc: 5 });
  assert.equal((await chamar('painel')).corpo.alunos.find((a) => a.id === bia).modalidade, 'online');

  // Convite: o aluno diz a modalidade; online não precisa de horário, presencial precisa
  const pessoal = sair();
  r = await chamar('convite/rafa');
  assert.equal(r.corpo.modalidades, 'ambos');
  r = await chamar('convite/rafa', 'POST', { nome: 'Caio Reis', whatsapp: '62955556666', aceite: true, tipo: 'novo', horarios: [] });
  assert.equal(r.status, 400);
  assert.match(r.corpo.erro, /presencial ou online/);
  r = await chamar('convite/rafa', 'POST', { nome: 'Caio Reis', whatsapp: '62955556666', aceite: true, tipo: 'novo', modalidade: 'online', horarios: [{ dia: 1, hora: '06:00' }] });
  assert.equal(r.status, 200, 'online entra sem horário (o que vier é ignorado)');
  r = await chamar('convite/rafa', 'POST', { nome: 'Duda Paz', whatsapp: '62977778888', aceite: true, tipo: 'novo', modalidade: 'presencial', horarios: [] });
  assert.equal(r.status, 400);
  assert.equal((await chamar('convite/rafa')).corpo.agenda.livres.length, 2, 'o online não ocupou vaga');

  entrar(pessoal);
  r = await chamar('painel');
  const caio = r.corpo.alunos.find((a) => a.nome === 'Caio Reis');
  assert.equal(caio.modalidade, 'online');
  assert.deepEqual(caio.horarios, []);
  esquecerBanco();
});

test('personal só online: sem agenda e sem espera no link de cadastro', async () => {
  esquecerBanco();
  const env = { DB: bancoFalso() };
  const { chamar, sair } = cliente(env);
  await chamar('conta/criar', 'POST', { nome: 'Lia Online', email: 'lia@exemplo.com', senha: 'senha-forte-1', slug: 'lia', aceiteTermos: true });
  await chamar('conta/modalidades', 'PUT', { modalidades: 'online' });
  // Mesmo sem decidir sobre a agenda, o link funciona: online não tem horário
  sair();
  let r = await chamar('convite/lia');
  assert.equal(r.corpo.configurando, undefined);
  assert.equal(r.corpo.agenda, null);
  r = await chamar('convite/lia', 'POST', { nome: 'Edu Lins', whatsapp: '62999990000', aceite: true, tipo: 'novo' });
  assert.equal(r.status, 200);
  esquecerBanco();
});
