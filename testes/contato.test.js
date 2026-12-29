// Celular do personal, autorização para novidades e mensagens da administração.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bancoFalso } from './banco-falso.js';
import { atenderApi } from '../src/api.js';
import { esquecerBanco } from '../lib/banco.js';
import { momentoDoContato, lerContatos } from '../lib/contato.js';
import { MOMENTOS, textoMensagem } from '../public/js/mensagens.js';

const ADMIN_KEY = 'chave-de-administracao-de-teste-123';

function ambiente() {
  esquecerBanco();
  const env = { DB: bancoFalso(), ADMIN_KEY };
  const cookies = {};
  const chamar = async (quem, caminho, metodo = 'GET', dados) => {
    const r = await atenderApi(new Request('https://renova.exemplo/api/' + caminho, {
      method: metodo,
      headers: { 'content-type': 'application/json', cookie: cookies[quem] || '' },
      body: dados ? JSON.stringify(dados) : undefined,
    }), env, caminho.split('/'));
    const c = r.headers.get('set-cookie');
    if (c) cookies[quem] = c.split(';')[0];
    return { status: r.status, corpo: await r.json() };
  };
  return { env, chamar };
}
const conta = (n, extra = {}) => ({ nome: `Ana ${n}`, email: `ana${n}@exemplo.com`, senha: 'segredo123', slug: `ana${n}`, aceiteTermos: true, ...extra });
const um = (env, sql) => env.DB.sqlite.prepare(sql).get();

test('contato: celular é opcional, conferido e pedido uma vez só', async () => {
  const { env, chamar } = ambiente();
  assert.equal((await chamar('a', 'conta/criar', 'POST', conta(1))).status, 200);
  let p = (await chamar('a', 'painel')).corpo.personal;
  assert.deepEqual([p.celular, p.novidades, p.pedirCelular], ['', false, false]); // deixou em branco no cadastro: não pede de novo

  const ruim = await chamar('b', 'conta/criar', 'POST', conta(2, { celular: '123' }));
  assert.equal(ruim.status, 400);
  assert.match(ruim.corpo.erro, /celular/);
  assert.equal((await chamar('b', 'conta/criar', 'POST', conta(2, { celular: '(62) 999998888', novidades: true }))).status, 200);
  p = (await chamar('b', 'painel')).corpo.personal;
  assert.deepEqual([p.celular, p.novidades], ['5562999998888', true]);

  // Conta criada antes do campo: o app pede, e "Agora não" encerra o pedido sem mudar nada.
  env.DB.sqlite.exec('UPDATE personais SET celular_pedido_em = NULL WHERE id = 1');
  assert.equal((await chamar('a', 'painel')).corpo.personal.pedirCelular, true);
  assert.deepEqual((await chamar('a', 'conta/contato', 'PUT', {})).corpo, { celular: '', novidades: false });
  assert.equal((await chamar('a', 'painel')).corpo.personal.pedirCelular, false);
});

test('contato: autorização de novidades guarda a data, pode ser retirada e entra na exportação', async () => {
  const { env, chamar } = ambiente();
  await chamar('a', 'conta/criar', 'POST', conta(1));
  await chamar('a', 'conta/contato', 'PUT', { celular: '62999998888', novidades: true });
  const dada = um(env, 'SELECT novidades_em, novidades_retirada_em FROM personais');
  assert.ok(dada.novidades_em && !dada.novidades_retirada_em);
  await chamar('a', 'conta/contato', 'PUT', { celular: '62999998888', novidades: true });
  assert.equal(um(env, 'SELECT novidades_em FROM personais').novidades_em, dada.novidades_em); // salvar de novo não muda a data
  assert.deepEqual((await chamar('a', 'conta/contato', 'PUT', { celular: '', novidades: false })).corpo, { celular: '', novidades: false });
  const fim = um(env, 'SELECT celular, novidades_em, novidades_retirada_em FROM personais');
  assert.ok(!fim.celular && fim.novidades_em && fim.novidades_retirada_em);
  const exportado = (await chamar('a', 'conta/exportar')).corpo.personal;
  assert.equal(exportado.celular, null);
  assert.ok(exportado.novidades.retiradasEm);
  assert.equal((await chamar('ninguem', 'conta/contato', 'PUT', {})).status, 401);
});

test('contato: o momento segue o teste, os alunos e a primeira baixa', () => {
  const agora = new Date('2026-12-28T21:00:00Z');
  const p = (idade, fim, extra = {}) => ({
    plano: 'teste', criado_em: new Date(+agora - idade * 86400000).toISOString(), acesso_ate: new Date(+agora + fim * 86400000).toISOString(), ...extra,
  });
  const momento = (x, uso) => momentoDoContato(x, uso, agora);
  assert.equal(momento(p(0.1, 6.9)), 'boas_vindas');
  assert.equal(momento(p(2, 5)), 'parado');
  assert.equal(momento(p(2, 5), { alunos: 5, baixas: 0 }), 'parado');
  assert.equal(momento(p(2, 5), { alunos: 5, baixas: 1 }), null);
  assert.equal(momento(p(5.5, 1.5), { alunos: 9, baixas: 4 }), 'teste_acabando');
  assert.equal(momento(p(10, -3)), 'teste_acabou');
  assert.equal(momento(p(60, -53)), null);
  assert.equal(momento(p(10, 20, { plano: 'mensal' })), null);
  assert.equal(momento(p(2, 5, { cortesia: 1 })), null);
  assert.equal(momento(p(2, 5, { bloqueado: 1 })), null);
  assert.deepEqual([lerContatos(null), lerContatos('estragado'), lerContatos('[1]')], [{}, {}, {}]);
});

test('contato: a administração vê quem chamar, anota o envio e só manda novidade a quem autorizou', async () => {
  const { chamar } = ambiente();
  await chamar('a', 'conta/criar', 'POST', conta(1, { celular: '62999998888' }));
  assert.equal((await chamar('adm', 'admin/usuarios/1', 'PUT', { acao: 'contato', tipo: 'boas_vindas' })).status, 401);
  await chamar('adm', 'admin/entrar', 'POST', { chave: ADMIN_KEY });
  let u = (await chamar('adm', 'admin/usuarios')).corpo.usuarios[0];
  assert.deepEqual([u.celular, u.momento, u.contatos, u.ativos], ['5562999998888', 'boas_vindas', {}, 0]);
  assert.equal((await chamar('adm', 'admin/resumo')).corpo.usuarios.chamar, 1);

  const anotar = (dados) => chamar('adm', 'admin/usuarios/1', 'PUT', { acao: 'contato', ...dados });
  u = (await anotar({ tipo: 'boas_vindas' })).corpo.usuario;
  assert.ok(u.contatos.boas_vindas);
  assert.equal((await chamar('adm', 'admin/resumo')).corpo.usuarios.chamar, 0);
  assert.deepEqual((await anotar({ tipo: 'boas_vindas', desfazer: true })).corpo.usuario.contatos, {});
  assert.equal((await anotar({ tipo: 'outra' })).status, 400);
  assert.equal((await anotar({ tipo: 'novidade' })).status, 400);
  // Mensagem livre: vale sem autorização de novidades e não tira a pessoa da lista de quem chamar.
  assert.ok((await anotar({ tipo: 'livre' })).corpo.usuario.contatos.livre);
  assert.equal((await chamar('adm', 'admin/resumo')).corpo.usuarios.chamar, 1);
  await chamar('a', 'conta/contato', 'PUT', { novidades: true });
  assert.ok((await anotar({ tipo: 'novidade' })).corpo.usuario.contatos.novidade);
});

test('contato: primeiros passos do painel contam alunos ativos e a primeira baixa', async () => {
  const { chamar } = ambiente();
  await chamar('a', 'conta/criar', 'POST', conta(1));
  assert.deepEqual((await chamar('a', 'painel')).corpo.passos, { meta: 5, alunos: 0, baixa: false });
  const aluno = { modo: 'pacote', pacoteAulas: 10, valor: 50000 };
  assert.equal((await chamar('a', 'alunos', 'POST', { ...aluno, nome: 'Lia', whatsapp: '62988887777' })).status, 200);
  assert.deepEqual((await chamar('a', 'painel')).corpo.passos, { meta: 5, alunos: 1, baixa: false });
  assert.equal((await chamar('a', 'alunos', 'POST', { ...aluno, nome: 'Rui', whatsapp: '62988886666', pacotePago: true })).status, 200);
  assert.deepEqual((await chamar('a', 'painel')).corpo.passos, { meta: 5, alunos: 2, baixa: true });
});

test('contato: cada momento tem mensagem com o primeiro nome e o endereço certo', () => {
  const u = { nome: 'Ana Souza', ativos: 1, diasRestantes: 1 };
  for (const tipo of Object.keys(MOMENTOS)) {
    const t = textoMensagem(tipo, u, 'https://app.exemplo');
    assert.ok(t.startsWith('Oi, Ana! Aqui é a Japa, do Renova.AI'), tipo);
    assert.ok(!/undefined|cobran/i.test(t), tipo);
  }
  assert.match(textoMensagem('teste_acabando', u, ''), /em 1 dia/);
  assert.match(textoMensagem('novidade', u, ''), /SAIR/);
  assert.match(textoMensagem('boas_vindas', u, 'https://app.exemplo'), /1\. Entre no seu painel: https:\/\/app\.exemplo\/painel\n2\. .*link de convite/);
  assert.equal(textoMensagem('livre', u, '').trim(), 'Oi, Ana! Aqui é a Japa, do Renova.AI 💚');
});
