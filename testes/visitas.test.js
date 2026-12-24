// Aba Visitas: leitura do Google Analytics (simulado) e contador de uso das telas.
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, createVerify } from 'node:crypto';
import { bancoFalso } from './banco-falso.js';
import { atenderApi } from '../src/api.js';
import { esquecerAnalytics } from '../lib/analytics.js';
import { TELAS } from '../lib/uso.js';
import { esquecerBanco } from '../lib/banco.js';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const CREDENCIAL = JSON.stringify({ client_email: 'leitor@teste.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) });
const ADMIN_KEY = 'chave-de-administracao-de-teste-123';
const resposta = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } });
const linha = (d, n) => ({ dimensionValues: d.map((value) => ({ value })), metricValues: n.map((x) => ({ value: String(x) })) });

// Google de mentira: responde pelas dimensões pedidas.
const LINHAS = {
  '': [linha(['date_range_0'], [40, 30, 50, 70, 95.4, 0.62]), linha(['date_range_1'], [20, 20, 25, 30, 10, 0.5])],
  date: [linha(['20261224'], [40, 50])],
  sessionSourceMedium: [linha(['instagram / bio'], [30, 25]), linha(['(direct) / (none)'], [20, 15])],
  sessionManualAdContent: [linha(['video1'], [30, 25]), linha(['(not set)'], [20, 15])],
  eventName: [linha(['page_view'], [70, 40]), linha(['clique_testar'], [12, 10]), linha(['sign_up'], [4, 4])],
  'sessionManualAdContent,eventName': [linha(['video1', 'clique_testar'], [9]), linha(['video1', 'sign_up'], [3])],
  'sessionSourceMedium,eventName': [linha(['instagram / bio', 'assinatura_paga'], [1])],
  city: [linha(['Goiania'], [22]), linha(['(not set)'], [3])],
  deviceCategory: [linha(['mobile'], [36])],
  hour: [linha(['20'], [9]), linha(['08'], [3])],
};
function google(pedidos, falha) {
  return async (url, opcoes) => {
    pedidos.push(url.split(/[/:]/).pop());
    if (url === 'https://oauth2.googleapis.com/token') {
      const [c, d, s] = new URLSearchParams(opcoes.body).get('assertion').split('.');
      assert.ok(createVerify('RSA-SHA256').update(c + '.' + d).verify(publicKey, Buffer.from(s, 'base64url')), 'assinatura do JWT');
      assert.equal(JSON.parse(Buffer.from(d, 'base64url')).scope, 'https://www.googleapis.com/auth/analytics.readonly');
      return resposta({ access_token: 'token-falso', expires_in: 3600 });
    }
    assert.equal(opcoes.headers.authorization, 'Bearer token-falso');
    if (falha) return falha();
    if (url.endsWith(':runRealtimeReport')) return resposta({ rows: [{ metricValues: [{ value: '3' }] }] });
    const { requests } = JSON.parse(opcoes.body);
    assert.ok(requests.length <= 5, 'o Google aceita até 5 relatórios por pedido');
    return resposta({ reports: requests.map((r) => ({ rows: LINHAS[r.dimensions.map((x) => x.name).join(',')] })) });
  };
}

async function cliente(env) {
  let cookie = '';
  const chamar = async (rota, metodo = 'GET', corpo) => {
    const r = await atenderApi(new Request('https://teste.local/api/' + rota, { method: metodo, headers: { cookie, 'content-type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined }), env, rota.split('?')[0].split('/'));
    if (r.headers.get('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0];
    return { status: r.status, dados: await r.json() };
  };
  return chamar;
}
async function administracao(mais = {}) {
  esquecerBanco();
  const env = { DB: bancoFalso(), ADMIN_KEY, ...mais };
  const chamar = await cliente(env);
  assert.equal((await chamar('admin/visitas')).status, 401);
  await chamar('admin/entrar', 'POST', { chave: ADMIN_KEY });
  return { env, chamar };
}

beforeEach(esquecerAnalytics);

test('visitas: sem a credencial, avisa que falta ligar e mostra o contador', async () => {
  const { chamar } = await administracao();
  const { status, dados } = await chamar('admin/visitas');
  assert.equal(status, 200);
  assert.deepEqual(dados.analytics, { configurado: false });
  assert.equal(dados.dias, 7);
  assert.equal(dados.uso.painel.length + dados.uso.alunos.length, Object.keys(TELAS).length);
});

test('visitas: lê o Google Analytics, junta o funil por vídeo e origem e guarda por 5 minutos', async () => {
  const pedidos = [];
  const { chamar } = await administracao({ GA_CREDENCIAL: CREDENCIAL, GA_FETCH: google(pedidos) });
  const { analytics: g } = (await chamar('admin/visitas?dias=28')).dados;
  assert.equal(g.erro, undefined);
  assert.equal(g.dias, 28);
  assert.equal(g.agora, 3);
  assert.deepEqual(g.totais, { visitantes: 40, novos: 30, visitas: 50, telas: 70, segundos: 95, engajamento: 62 });
  assert.equal(g.anterior.visitas, 25);
  assert.deepEqual(g.porDia, [{ dia: '2026-12-24', visitantes: 40, visitas: 50 }]);
  assert.deepEqual(g.videos, [{ nome: 'video1', visitas: 30, testar: 9, contas: 3, assinaturas: 0 }]);
  assert.equal(g.origens[0].assinaturas, 1);
  assert.deepEqual(g.cidades, [{ nome: 'Goiania', total: 22 }, { nome: '', total: 3 }]);
  assert.deepEqual(g.horas.map((h) => h.hora), [8, 20]);
  assert.equal(pedidos.filter((p) => p === 'batchRunReports').length, 2);
  await chamar('admin/visitas?dias=28');
  assert.equal(pedidos.filter((p) => p === 'batchRunReports').length, 2, 'relatórios guardados');
  assert.equal((await chamar('admin/visitas?dias=9999')).dados.dias, 7);
});

test('visitas: problema no Google vira mensagem clara, sem derrubar a aba', async () => {
  const casos = [
    [{ GA_CREDENCIAL: 'nada' }, /GA_CREDENCIAL/],
    [{ GA_CREDENCIAL: CREDENCIAL, GA_FETCH: google([], () => resposta({ error: { status: 'PERMISSION_DENIED', message: 'User does not have sufficient permissions' } }, 403)) }, /acesso de leitor.*leitor@teste/],
    [{ GA_CREDENCIAL: CREDENCIAL, GA_FETCH: google([], () => resposta({ error: { message: 'API has not been used in project' } }, 403)) }, /ativar a "Google Analytics Data API"/],
    [{ GA_CREDENCIAL: CREDENCIAL, GA_FETCH: async () => { throw new Error('rede'); } }, /Tente de novo/],
  ];
  for (const [env, esperado] of casos) {
    esquecerAnalytics();
    const r = await (await administracao(env)).chamar('admin/visitas');
    assert.equal(r.status, 200);
    assert.match(r.dados.analytics.erro, esperado);
    assert.ok(r.dados.uso.painel);
  }
});

test('contador de uso: soma por tela e dia, sem dizer quem; painel só conta com sessão', async () => {
  const { env, chamar: adm } = await administracao();
  const aluno = await cliente(env);
  assert.equal((await aluno('uso', 'POST', { tela: 'aluno:trilha' })).status, 200);
  await aluno('uso', 'POST', { tela: 'aluno:trilha' });
  assert.equal((await aluno('uso', 'POST', { tela: 'aluno:qualquer' })).status, 400);
  assert.equal((await aluno('uso', 'POST', { tela: 'constructor' })).status, 400);
  assert.equal((await aluno('uso', 'POST', { tela: 'painel:agenda' })).status, 401);
  const p = await cliente(env);
  await p('conta/criar', 'POST', { nome: 'Rafa', email: 'rafa@exemplo.com', senha: 'senha-forte-1', slug: 'rafa-teste', aceiteTermos: true });
  assert.equal((await p('uso', 'POST', { tela: 'painel:agenda' })).status, 200);
  const { uso } = (await adm('admin/visitas?dias=1')).dados;
  assert.deepEqual(uso.alunos[0], { nome: 'Trilha', total: 2 });
  assert.deepEqual(uso.painel[0], { nome: 'Agenda', total: 1 });
  assert.deepEqual(env.DB.sqlite.prepare('PRAGMA table_info(uso)').all().map((c) => c.name), ['dia', 'tela', 'total']);
});
