// Página de vendas: preços iguais aos do app, links que existem e medição coerente com a Política de privacidade.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { bancoFalso } from './banco-falso.js';
import { atenderApi } from '../src/api.js';
import { CONFIG_PADRAO, tabelaPlanos } from '../lib/assinatura.js';
import { entregarVideo } from '../lib/video.js';
import { GA4_ID, META_PIXEL_ID } from '../public/js/medicao.js';

const ler = (arquivo) => readFileSync(new URL('../public/' + arquivo, import.meta.url), 'utf8');
const pagina = ler('index.html');
const reais = (c) => 'R$ ' + (c / 100).toFixed(2).replace('.', ',');

test('GET /api/planos é público e devolve só preços e dias de teste', async () => {
  const env = { DB: bancoFalso() };
  const r = await atenderApi(new Request('https://teste.local/api/planos'), env, ['planos']);
  assert.equal(r.status, 200);
  const corpo = await r.json();
  assert.deepEqual(Object.keys(corpo).sort(), ['diasTeste', 'planos']);
  assert.equal(corpo.diasTeste, 7);
  assert.equal(corpo.planos.anual.cartao, 19900);
});

test('os preços escritos na página são os do app', () => {
  const t = tabelaPlanos(CONFIG_PADRAO);
  for (const plano of t.ordem) {
    const cartao = pagina.match(new RegExp(`<article[^>]*data-plano="${plano}">([\\s\\S]*?)</article>`))[1];
    assert.ok(cartao.includes(reais(t[plano].cartao)), `${plano} no cartão`);
    assert.ok(cartao.includes(reais(t[plano].pix)), `${plano} no Pix`);
    if (plano !== 'mensal') assert.ok(cartao.includes(reais(t[plano].porMes)), `${plano} por mês`);
    assert.ok(cartao.includes(`/painel?criar=1&amp;plano=${plano}`), `${plano}: botão`);
  }
  assert.ok(pagina.includes(reais(t.anual.economia)));
});

test('links e imagens da página existem', () => {
  const ids = new Set([...pagina.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
  for (const [, alvo] of pagina.matchAll(/(?:href|src)="([^"]+)"/g)) {
    if (alvo.startsWith('#')) assert.ok(ids.has(alvo.slice(1)), alvo);
    else if (alvo.startsWith('/') && alvo !== '/') {
      const caminho = alvo.split('?')[0].slice(1).replace(/^video\/(.+)$/, 'vendas/$1.mp4');
      const arquivo = caminho.includes('.') ? caminho : caminho + '.html';
      assert.ok(existsSync(new URL('../public/' + arquivo, import.meta.url)), alvo);
    }
  }
});

test('só dá para ligar a medição com a Política de privacidade atualizada', () => {
  const politica = ler('privacidade.html');
  if (GA4_ID) assert.match(politica, /Google Analytics/);
  if (META_PIXEL_ID) assert.match(politica, /Meta Pixel/);
  if (GA4_ID || META_PIXEL_ID) assert.doesNotMatch(politica, /nem ferramentas de rastreamento/);
  // A política cita só o que está ligado.
  for (const [id, nome] of [[GA4_ID, 'Google Analytics'], [META_PIXEL_ID, 'Meta Pixel']]) assert.equal(politica.includes(nome), !!id, `política: ${nome}`);
  // Sem aceite prévio: a política informa a base legal e traz o botão de desligar.
  if (GA4_ID) {
    assert.match(politica, /legítimo interesse/);
    assert.match(politica, /id="medicao"/);
    assert.match(politica, /botaoDeMedicao/);
  }
});

test('vídeos da página atendem pedidos de trecho, exigidos pelo Safari', async () => {
  const env = { ASSETS: { fetch: async (p) => (p.url.endsWith('/vendas/teste.mp4') ? new Response('0123456789', { headers: { 'content-type': 'video/mp4' } }) : new Response('', { status: 404 })) } };
  const pedir = (range, nome = 'teste') => entregarVideo(new Request('https://teste.local/video/' + nome, { headers: range ? { range } : {} }), env, nome);
  const inteiro = await pedir();
  assert.equal(inteiro.status, 200);
  assert.equal(await inteiro.text(), '0123456789');
  for (const [range, texto, faixa] of [['bytes=0-1', '01', '0-1'], ['bytes=4-', '456789', '4-9'], ['bytes=-3', '789', '7-9'], ['bytes=8-99', '89', '8-9']]) {
    const r = await pedir(range);
    assert.equal(r.status, 206);
    assert.equal(r.headers.get('content-range'), `bytes ${faixa}/10`);
    assert.equal(await r.text(), texto);
  }
  assert.equal((await pedir('bytes=20-')).status, 416);
  assert.equal((await pedir(null, 'outro')).status, 404);
  assert.equal((await pedir(null, '../painel')).status, 404);
});
