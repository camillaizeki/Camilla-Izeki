// Notificações no celular (Web Push) sem bibliotecas: só a criptografia padrão do Workers (WebCrypto).
// - VAPID (RFC 8292): o app se identifica para o serviço de push com um JWT assinado (ES256).
// - Conteúdo cifrado (RFC 8291, "aes128gcm"): só o aparelho do personal consegue ler a mensagem.
// As chaves VAPID são criadas sozinhas no primeiro uso e ficam no banco (tabela meta); dá para
// fixá-las nos segredos VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY (formato da biblioteca web-push).

const texto = (t) => new TextEncoder().encode(t);

export const base64url = {
  codificar(dados) {
    const bytes = new Uint8Array(dados);
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },
  decodificar(t) {
    let s = String(t).replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  },
};

function juntar(...partes) {
  const saida = new Uint8Array(partes.reduce((t, p) => t + p.length, 0));
  let pos = 0;
  for (const p of partes) {
    saida.set(p, pos);
    pos += p.length;
  }
  return saida;
}

// Serviços de push dos navegadores. O app só manda para eles (o endereço vem do celular do personal).
const SERVICOS = [
  /^fcm\.googleapis\.com$/, // Chrome, Edge no Android, Samsung Internet
  /^android\.googleapis\.com$/,
  /(^|\.)push\.services\.mozilla\.com$/, // Firefox
  /(^|\.)push\.apple\.com$/, // Safari (iPhone com o app na tela de início, Mac)
  /(^|\.)notify\.windows\.com$/, // Edge no Windows
];

export function enderecoValido(endpoint) {
  try {
    const u = new URL(endpoint);
    return u.protocol === 'https:' && SERVICOS.some((r) => r.test(u.hostname));
  } catch {
    return false;
  }
}

// ---------- Chaves VAPID ----------

export async function gerarChavesVapid() {
  const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const publica = base64url.codificar(await crypto.subtle.exportKey('raw', par.publicKey));
  const { d } = await crypto.subtle.exportKey('jwk', par.privateKey);
  return { publica, privada: d };
}

// { publica: base64url dos 65 bytes da chave pública, privada: base64url dos 32 bytes "d" }
export async function chavesVapid(env, db) {
  if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) return { publica: env.VAPID_PUBLIC_KEY, privada: env.VAPID_PRIVATE_KEY };
  const linha = await db.prepare("SELECT valor FROM meta WHERE chave = 'vapid'").first();
  if (linha?.valor) return JSON.parse(linha.valor);
  const novas = await gerarChavesVapid();
  // Dois acessos ao mesmo tempo: fica a primeira gravada.
  await db.prepare("INSERT INTO meta (chave, valor) VALUES ('vapid', ?) ON CONFLICT (chave) DO NOTHING").bind(JSON.stringify(novas)).run();
  const salva = await db.prepare("SELECT valor FROM meta WHERE chave = 'vapid'").first();
  return JSON.parse(salva.valor);
}

function jwkPrivada({ publica, privada }) {
  const pub = base64url.decodificar(publica);
  return {
    kty: 'EC', crv: 'P-256', d: privada,
    x: base64url.codificar(pub.slice(1, 33)), y: base64url.codificar(pub.slice(33, 65)),
  };
}

export async function tokenVapid(endpoint, chaves, contato, agora = Date.now()) {
  const cabecalho = base64url.codificar(texto(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const corpo = base64url.codificar(texto(JSON.stringify({
    aud: new URL(endpoint).origin,
    exp: Math.floor(agora / 1000) + 12 * 3600,
    sub: contato,
  })));
  const chave = await crypto.subtle.importKey('jwk', jwkPrivada(chaves), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const assinatura = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, chave, texto(`${cabecalho}.${corpo}`));
  return `${cabecalho}.${corpo}.${base64url.codificar(assinatura)}`;
}

// ---------- Conteúdo cifrado (aes128gcm) ----------

async function hkdf(sal, material, info, bytes) {
  const chave = await crypto.subtle.importKey('raw', material, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: sal, info }, chave, bytes * 8));
}

// Chaves de conteúdo a partir do segredo combinado (usado para cifrar aqui e decifrar nos testes).
export async function chavesDeConteudo(segredo, auth, publicaAparelho, publicaServidor, sal) {
  const ikm = await hkdf(auth, segredo, juntar(texto('WebPush: info\0'), publicaAparelho, publicaServidor), 32);
  return {
    cek: await hkdf(sal, ikm, texto('Content-Encoding: aes128gcm\0'), 16),
    nonce: await hkdf(sal, ikm, texto('Content-Encoding: nonce\0'), 12),
  };
}

export async function cifrar(mensagem, p256dh, auth) {
  const publicaAparelho = base64url.decodificar(p256dh);
  const segredoAuth = base64url.decodificar(auth);
  const local = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const publicaServidor = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey));
  const chaveAparelho = await crypto.subtle.importKey('raw', publicaAparelho, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const segredo = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: chaveAparelho }, local.privateKey, 256));
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const { cek, nonce } = await chavesDeConteudo(segredo, segredoAuth, publicaAparelho, publicaServidor, sal);
  const chave = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  // Um único bloco: a mensagem seguida do delimitador 0x02 (último bloco, sem enchimento).
  const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, chave, juntar(texto(mensagem), new Uint8Array([2]))));
  const cabecalho = new Uint8Array(21 + publicaServidor.length);
  cabecalho.set(sal, 0);
  new DataView(cabecalho.buffer).setUint32(16, 4096);
  cabecalho[20] = publicaServidor.length;
  cabecalho.set(publicaServidor, 21);
  return juntar(cabecalho, cifrado);
}

// Envia uma notificação. Devolve o status HTTP do serviço de push:
// 201 entregue; 404 ou 410 a inscrição não existe mais (o personal desativou ou trocou de aparelho).
export async function enviarPush(inscricao, dados, { chaves, contato, buscar = fetch, validade = 20 * 3600 }) {
  if (!enderecoValido(inscricao.endpoint)) return 410;
  const corpo = await cifrar(JSON.stringify(dados), inscricao.p256dh, inscricao.auth);
  const resposta = await buscar(inscricao.endpoint, {
    method: 'POST',
    headers: {
      Authorization: `vapid t=${await tokenVapid(inscricao.endpoint, chaves, contato)}, k=${chaves.publica}`,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(validade),
      Urgency: 'normal',
    },
    body: corpo,
  });
  return resposta.status;
}
