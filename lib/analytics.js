// Leitura do Google Analytics (página de vendas) para a aba Visitas da administração.
// Usa a Data API com uma conta de serviço que só lê; a chave dela fica no segredo GA_CREDENCIAL (o JSON baixado do Google Cloud).
// Os números vêm prontos do Google, somados: nenhuma pessoa é identificada.
export const GA_PROPRIEDADE = '571527181'; // propriedade "Renova.AI"
export const PERIODOS = [1, 7, 28, 90]; // dias, contando hoje

const API = `https://analyticsdata.googleapis.com/v1beta/properties/${GA_PROPRIEDADE}`;
const TOKEN = 'https://oauth2.googleapis.com/token';
const ESCOPO = 'https://www.googleapis.com/auth/analytics.readonly';
const CINCO_MINUTOS = 5 * 60 * 1000;

export class ErroGA extends Error {}

let token = null; // { valor, ate, email }
const guardados = new Map(); // relatórios dos últimos 5 minutos, por período

// Só para os testes.
export function esquecerAnalytics() {
  token = null;
  guardados.clear();
}

export const analyticsConfigurado = (env) => !!env.GA_CREDENCIAL;

const base64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const textoB64 = (t) => base64url(new TextEncoder().encode(t));

function lerCredencial(env) {
  let c;
  try {
    c = JSON.parse(env.GA_CREDENCIAL);
  } catch { /* tratado abaixo */ }
  if (!c?.client_email || !c?.private_key) throw new ErroGA('O segredo GA_CREDENCIAL não tem o conteúdo esperado. Cole nele o arquivo JSON inteiro da conta de serviço.');
  return c;
}

const buscar = (env, url, opcoes) => (env.GA_FETCH || fetch)(url, opcoes);

async function pegarToken(env) {
  const c = lerCredencial(env);
  const agora = Math.floor(Date.now() / 1000);
  if (token && token.email === c.client_email && token.ate > agora + 60) return token.valor;
  let assinado;
  try {
    const der = Uint8Array.from(atob(c.private_key.replace(/-----[^-]+-----/g, '').replace(/\s/g, '')), (x) => x.charCodeAt(0));
    const chave = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
    const corpo = `${textoB64(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${textoB64(JSON.stringify({ iss: c.client_email, scope: ESCOPO, aud: TOKEN, iat: agora, exp: agora + 3600 }))}`;
    assinado = `${corpo}.${base64url(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', chave, new TextEncoder().encode(corpo)))}`;
  } catch {
    throw new ErroGA('A chave dentro de GA_CREDENCIAL não pôde ser lida. Baixe o JSON de novo e cole o conteúdo inteiro.');
  }
  const r = await buscar(env, TOKEN, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: assinado }).toString(),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.access_token) throw new ErroGA('O Google recusou a chave de leitura. Ela pode ter sido apagada: crie outra e troque o segredo GA_CREDENCIAL.');
  token = { valor: d.access_token, ate: agora + (d.expires_in || 3600), email: c.client_email };
  return token.valor;
}

async function consultar(env, metodo, corpo) {
  const r = await buscar(env, `${API}:${metodo}`, {
    method: 'POST',
    headers: { authorization: 'Bearer ' + (await pegarToken(env)), 'content-type': 'application/json' },
    body: JSON.stringify(corpo),
  });
  const d = await r.json().catch(() => ({}));
  if (r.ok) return d;
  console.error('analytics', r.status, d?.error?.status, d?.error?.message);
  if (r.status === 403) {
    if (/has not been used|is disabled|SERVICE_DISABLED/i.test(JSON.stringify(d))) throw new ErroGA('Falta ativar a "Google Analytics Data API" no projeto do Google Cloud.');
    throw new ErroGA(`Falta dar acesso de leitor, no Google Analytics, para ${lerCredencial(env).client_email}.`);
  }
  if (r.status === 429) throw new ErroGA('O limite de consultas do Google foi atingido. Tente de novo em uma hora.');
  throw new ErroGA('O Google Analytics não respondeu agora. Tente de novo em instantes.');
}

const nomes = (lista) => lista.map((name) => ({ name }));
const pedido = (dateRanges, dimensoes, metricas, limite = 10, mais = {}) => ({
  dateRanges, dimensions: nomes(dimensoes), metrics: nomes(metricas), limit: String(limite),
  orderBys: [{ metric: { metricName: metricas[0] }, desc: true }], ...mais,
});
const linhas = (r) => (r?.rows || []).map((l) => ({ d: (l.dimensionValues || []).map((x) => x.value), n: (l.metricValues || []).map((x) => Number(x.value) || 0) }));
const vazio = (t) => !t || t === '(not set)';
const emLista = (r) => linhas(r).map((l) => ({ nome: vazio(l.d[0]) ? '' : l.d[0], total: l.n[0] }));

// Passos da página de vendas até a assinatura, na ordem (public/js/medicao.js).
const FUNIL = { clique_testar: 'testar', sign_up: 'contas', assinatura_paga: 'assinaturas' };

async function relatorio(env, dias) {
  const guardado = guardados.get(dias);
  if (guardado && guardado.ate > Date.now()) return guardado.dados;
  const periodo = [{ startDate: dias === 1 ? 'today' : `${dias - 1}daysAgo`, endDate: 'today' }];
  const comAnterior = [...periodo, { startDate: `${dias * 2 - 1}daysAgo`, endDate: `${dias}daysAgo` }];
  const soFunil = { dimensionFilter: { filter: { fieldName: 'eventName', inListFilter: { values: Object.keys(FUNIL) } } } };
  // O Google aceita até 5 relatórios por pedido.
  const [um, dois] = await Promise.all([
    consultar(env, 'batchRunReports', { requests: [
      pedido(comAnterior, [], ['activeUsers', 'newUsers', 'sessions', 'screenPageViews', 'averageSessionDuration', 'engagementRate'], 10, { orderBys: [] }),
      pedido(periodo, ['date'], ['activeUsers', 'sessions'], 100, { orderBys: [{ dimension: { dimensionName: 'date' } }] }),
      pedido(periodo, ['sessionSourceMedium'], ['sessions', 'activeUsers']),
      pedido(periodo, ['sessionManualAdContent'], ['sessions', 'activeUsers'], 50),
      pedido(periodo, ['eventName'], ['eventCount', 'activeUsers'], 30),
    ] }),
    consultar(env, 'batchRunReports', { requests: [
      pedido(periodo, ['sessionManualAdContent', 'eventName'], ['eventCount'], 200, soFunil),
      pedido(periodo, ['sessionSourceMedium', 'eventName'], ['eventCount'], 200, soFunil),
      pedido(periodo, ['city'], ['activeUsers']),
      pedido(periodo, ['deviceCategory'], ['activeUsers']),
      pedido(periodo, ['hour'], ['sessions'], 24),
    ] }),
  ]);
  const a = um.reports || [];
  const b = dois.reports || [];
  const totais = (qual) => {
    const n = linhas(a[0]).find((l) => l.d[0] === qual)?.n || [];
    return { visitantes: n[0] || 0, novos: n[1] || 0, visitas: n[2] || 0, telas: n[3] || 0, segundos: Math.round(n[4] || 0), engajamento: Math.round((n[5] || 0) * 100) };
  };
  // Junta visitas e passos do funil de cada origem (ou vídeo).
  const comFunil = (visitas, passos) => {
    const mapa = new Map(linhas(visitas).map((l) => [l.d[0], { nome: vazio(l.d[0]) ? '' : l.d[0], visitas: l.n[0], testar: 0, contas: 0, assinaturas: 0 }]));
    for (const l of linhas(passos)) if (mapa.has(l.d[0])) mapa.get(l.d[0])[FUNIL[l.d[1]]] += l.n[0];
    return [...mapa.values()];
  };
  const dados = {
    dias,
    em: new Date().toISOString(),
    totais: totais('date_range_0'),
    anterior: totais('date_range_1'),
    porDia: linhas(a[1]).map((l) => ({ dia: l.d[0].replace(/(\d{4})(\d\d)(\d\d)/, '$1-$2-$3'), visitantes: l.n[0], visitas: l.n[1] })),
    origens: comFunil(a[2], b[1]),
    videos: comFunil(a[3], b[0]).filter((v) => v.nome),
    acoes: linhas(a[4]).map((l) => ({ nome: l.d[0], total: l.n[0], pessoas: l.n[1] })),
    cidades: emLista(b[2]),
    aparelhos: emLista(b[3]),
    horas: linhas(b[4]).map((l) => ({ hora: Number(l.d[0]), visitas: l.n[0] })).sort((x, y) => x.hora - y.hora),
  };
  guardados.set(dias, { ate: Date.now() + CINCO_MINUTOS, dados });
  return dados;
}

async function agora(env) {
  const r = await consultar(env, 'runRealtimeReport', { metrics: nomes(['activeUsers']) });
  return linhas(r)[0]?.n[0] || 0;
}

// { configurado, erro?, agora, ...relatório }. Um problema no Google não derruba a aba: vira uma mensagem.
export async function lerAnalytics(env, dias) {
  if (!analyticsConfigurado(env)) return { configurado: false };
  try {
    const [r, n] = await Promise.all([relatorio(env, dias), agora(env)]);
    return { configurado: true, agora: n, ...r };
  } catch (e) {
    if (!(e instanceof ErroGA)) console.error(e);
    return { configurado: true, erro: e instanceof ErroGA ? e.message : 'Não consegui falar com o Google Analytics agora. Tente de novo em instantes.' };
  }
}
