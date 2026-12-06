// Estorno ou contestação da assinatura: o app tira sozinho o período que o pagamento tinha liberado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bancoFalso } from './banco-falso.js';
import { atenderApi } from '../src/api.js';
import { esquecerBanco } from '../lib/banco.js';
import { somarMeses } from '../lib/assinatura.js';

const pagamentosMP = new Map();
const resposta = (dados, status = 200) => new Response(JSON.stringify(dados), { status, headers: { 'content-type': 'application/json' } });

function montar() {
  esquecerBanco();
  pagamentosMP.clear();
  const env = {
    DB: bancoFalso(),
    ADMIN_KEY: 'chave-de-administracao-de-teste-123',
    MP_ACCESS_TOKEN: 'APP_USR-token-de-teste',
    MP_FETCH: async (url, opcoes) => {
      const u = new URL(url);
      if (u.pathname === '/v1/payments' && opcoes.method === 'POST') {
        const pag = JSON.parse(opcoes.body);
        return resposta({ id: 9001, status: 'pending', point_of_interaction: { transaction_data: { qr_code: 'PIX' + pag.external_reference } } });
      }
      if (u.pathname === '/v1/payments/search') {
        const ref = u.searchParams.get('external_reference');
        return resposta({ results: [...pagamentosMP.values()].filter((p) => p.external_reference === ref) });
      }
      const id = u.pathname.match(/^\/v1\/payments\/(\d+)$/)?.[1];
      if (id && pagamentosMP.has(id)) return resposta(pagamentosMP.get(id));
      return resposta({ message: 'not found' }, 404);
    },
  };
  let cookie = '';
  const chamar = async (caminho, metodo = 'GET', dados) => {
    const url = 'https://renova.exemplo/api/' + caminho;
    const r = await atenderApi(
      new Request(url, { method: metodo, headers: { 'content-type': 'application/json', cookie }, body: dados ? JSON.stringify(dados) : undefined }),
      env,
      new URL(url).pathname.slice(5).split('/')
    );
    const c = r.headers.get('set-cookie');
    if (c) cookie = c.split(';')[0];
    return { status: r.status, corpo: await r.json() };
  };
  const aviso = (id) => chamar('assinatura/webhook', 'POST', { type: 'payment', data: { id: String(id) } });
  const um = (sql, ...v) => env.DB.sqlite.prepare(sql).get(...v);
  return { env, chamar, aviso, um };
}

test('estorno do Pix: tira o período pago; o painel trava se o acesso vencer; aviso repetido não tira duas vezes', async () => {
  const { chamar, aviso, um } = montar();
  await chamar('conta/criar', 'POST', { nome: 'Rafa Lima', email: 'rafa@exemplo.com', senha: 'senha-forte-1', slug: 'rafa', aceiteTermos: true });
  const teste = um('SELECT acesso_ate FROM personais').acesso_ate;
  const { corpo } = await chamar('assinatura/checkout', 'POST', { plano: 'trimestral', metodo: 'pix' });
  const pag = { id: 9001, external_reference: String(corpo.id), status: 'approved', currency_id: 'BRL', transaction_amount: corpo.valor / 100 };
  pagamentosMP.set('9001', pag);
  await aviso(9001);
  const pago = um('SELECT plano, acesso_ate FROM personais');
  assert.equal(pago.plano, 'trimestral');
  assert.equal(pago.acesso_ate, somarMeses(teste, 3)); // os dias do teste continuam valendo

  // Estorno total: volta ao fim do teste
  pagamentosMP.set('9001', { ...pag, status: 'refunded' });
  await aviso(9001);
  await aviso(9001); // o Mercado Pago repete avisos
  assert.equal(um('SELECT acesso_ate FROM personais').acesso_ate, teste);
  const registro = um('SELECT status, aplicado, observacao FROM assinatura_pagamentos');
  assert.equal(registro.status, 'reembolsado');
  assert.equal(registro.aplicado, 2);
  assert.match(registro.observacao, /Estornado em .*: acesso reduzido em 3 meses\./);

  // Um aviso atrasado de "aprovado" não devolve o acesso
  pagamentosMP.set('9001', pag);
  await aviso(9001);
  assert.equal(um('SELECT acesso_ate FROM personais').acesso_ate, teste);

  // Se o acesso ficar no passado, o painel trava
  pagamentosMP.set('9001', { ...pag, status: 'refunded' });
  const { corpo: c2 } = await chamar('assinatura/checkout', 'POST', { plano: 'mensal', metodo: 'pix' });
  const pag2 = { id: 9002, external_reference: String(c2.id), status: 'approved', currency_id: 'BRL', transaction_amount: c2.valor / 100 };
  pagamentosMP.set('9002', pag2);
  await aviso(9002);
  um("UPDATE personais SET acesso_ate = '2026-01-20T00:00:00.000Z' RETURNING id");
  pagamentosMP.set('9002', { ...pag2, status: 'charged_back' }); // contestação no cartão também conta
  await aviso(9002);
  assert.equal(um('SELECT acesso_ate FROM personais').acesso_ate, '2025-12-20T00:00:00.000Z');
  assert.equal((await chamar('painel')).status, 402);
});

test('estorno de uma cobrança da renovação automática e aviso no resumo da administração', async () => {
  const { env, chamar, aviso, um } = montar();
  await chamar('conta/criar', 'POST', { nome: 'Bia Lima', email: 'bia@exemplo.com', senha: 'senha-forte-1', slug: 'bia', aceiteTermos: true });
  const antes = um('SELECT acesso_ate FROM personais').acesso_ate;
  env.DB.sqlite.prepare("INSERT INTO assinaturas_recorrentes (personal_id, plano, valor, mp_preapproval, status, criado_em) VALUES (1, 'mensal', 2490, 'pre123', 'ativa', '2026-12-01')").run();
  const cobranca = { id: 8001, external_reference: 'rec-1', status: 'approved', currency_id: 'BRL', transaction_amount: 24.9 };
  pagamentosMP.set('8001', cobranca);
  await aviso(8001);
  assert.equal(um('SELECT acesso_ate FROM personais').acesso_ate, somarMeses(antes, 1));
  pagamentosMP.set('8001', { ...cobranca, status: 'refunded' });
  await aviso(8001);
  assert.equal(um('SELECT acesso_ate FROM personais').acesso_ate, antes);

  // Devolução parcial: o Mercado Pago mantém "approved", e nada muda
  pagamentosMP.set('8002', { ...cobranca, id: 8002, transaction_amount_refunded: 10 });
  await aviso(8002);
  assert.equal(um('SELECT acesso_ate FROM personais').acesso_ate, somarMeses(antes, 1));

  await chamar('admin/entrar', 'POST', { chave: 'chave-de-administracao-de-teste-123' });
  const resumo = await chamar('admin/resumo');
  assert.equal(resumo.corpo.estornados30, 1);
});
