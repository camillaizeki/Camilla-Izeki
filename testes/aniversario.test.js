// Aniversário dos alunos: regras de data, cadastro, aviso no celular (Web Push cifrado) e por e-mail.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bancoFalso } from './banco-falso.js';
import { atenderApi } from '../src/api.js';
import { esquecerBanco } from '../lib/banco.js';
import { hojeBR, dataISO } from '../lib/jornada.js';
import { avisosDoDia } from '../lib/avisos.js';
import { base64url, cifrar, chavesDeConteudo, tokenVapid, gerarChavesVapid, enderecoValido } from '../lib/webpush.js';
import {
  validarNascimento, ehAniversario, diasAteAniversario, aniversariantesDoDia, proximosAniversarios, juntarNomes, textoDoAviso, rotuloNascimento,
} from '../public/js/aniversario.js';

const hoje = dataISO(hojeBR());
const mmddHoje = hoje.slice(5);

test('datas de aniversário', () => {
  assert.equal(validarNascimento({ dia: '7', mes: '3' }), '03-07');
  assert.equal(validarNascimento('1990-12-25'), '12-25');
  assert.equal(validarNascimento('02-29'), '02-29');
  assert.equal(validarNascimento(''), null);
  assert.equal(validarNascimento({ dia: '', mes: '' }), null);
  assert.throws(() => validarNascimento({ dia: 31, mes: 4 }), /dia do aniversário/);
  assert.throws(() => validarNascimento({ dia: 30, mes: 2 }), /dia do aniversário/);
  assert.throws(() => validarNascimento({ dia: 10, mes: 13 }), /mês/);
  assert.throws(() => validarNascimento('25/12'), /Confira/);

  assert.ok(ehAniversario('12-06', '2026-12-06'));
  assert.ok(!ehAniversario('12-07', '2026-12-06'));
  assert.ok(!ehAniversario(null, '2026-12-06'));
  // 29 de fevereiro: dia 28 nos anos comuns, 29 nos bissextos
  assert.ok(ehAniversario('02-29', '2027-02-28'));
  assert.ok(!ehAniversario('02-29', '2028-02-28'));
  assert.ok(ehAniversario('02-29', '2028-02-29'));

  assert.equal(diasAteAniversario('12-06', '2026-12-06'), 0);
  assert.equal(diasAteAniversario('12-07', '2026-12-06'), 1);
  assert.equal(diasAteAniversario('01-02', '2026-12-31'), 2, 'vira o ano');
  assert.equal(diasAteAniversario('12-05', '2026-12-06'), 364);
  assert.equal(rotuloNascimento('03-12'), '12 de março');

  const alunos = [
    { id: 1, nome: 'Bruno Lima', status: 'ativo', nascimento: '12-06' },
    { id: 2, nome: 'Ana Souza', status: 'novo', nascimento: '12-06' },
    { id: 3, nome: 'Carla Dias', status: 'inativo', nascimento: '12-06' },
    { id: 4, nome: 'Davi Reis', status: 'ativo', nascimento: '12-08' },
    { id: 5, nome: 'Eva Rocha', status: 'ativo', nascimento: null },
  ];
  assert.deepEqual(aniversariantesDoDia(alunos, '2026-12-06').map((a) => a.id), [2, 1], 'inativo fica de fora');
  assert.deepEqual(proximosAniversarios(alunos, '2026-12-06').map((x) => [x.aluno.id, x.faltam]), [[4, 2]]);
  assert.equal(juntarNomes(['Ana Souza', 'Bruno Lima', 'Carla Dias']), 'Ana, Bruno e Carla');
  assert.equal(textoDoAviso(['Ana Souza']).titulo, '🎂 Hoje é aniversário de Ana');
  assert.equal(textoDoAviso(['Ana Souza', 'Bruno Lima']).titulo, '🎂 Hoje tem 2 aniversariantes: Ana e Bruno');
});

// Lado do celular: decifra a mensagem como o navegador faria (RFC 8291).
async function aparelho() {
  const par = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const publica = new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  return {
    p256dh: base64url.codificar(publica),
    auth: base64url.codificar(auth),
    async decifrar(corpo) {
      const sal = corpo.slice(0, 16);
      const rs = new DataView(corpo.buffer, corpo.byteOffset).getUint32(16);
      const tam = corpo[20];
      const publicaServidor = corpo.slice(21, 21 + tam);
      assert.equal(rs, 4096);
      const chaveServidor = await crypto.subtle.importKey('raw', publicaServidor, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
      const segredo = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: chaveServidor }, par.privateKey, 256));
      const { cek, nonce } = await chavesDeConteudo(segredo, auth, publica, publicaServidor, sal);
      const chave = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
      const claro = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, chave, corpo.slice(21 + tam)));
      assert.equal(claro[claro.length - 1], 2, 'delimitador do último bloco');
      return new TextDecoder().decode(claro.slice(0, -1));
    },
  };
}

test('Web Push: chaves de conteúdo batem com o exemplo da RFC 8291', async () => {
  const uaPub = base64url.decodificar('BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4');
  const msg = base64url.decodificar('DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
  const asPub = msg.slice(21, 86);
  const priv = await crypto.subtle.importKey('jwk', {
    kty: 'EC', crv: 'P-256', d: 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94',
    x: base64url.codificar(uaPub.slice(1, 33)), y: base64url.codificar(uaPub.slice(33)),
  }, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  const pub = await crypto.subtle.importKey('raw', asPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const segredo = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: pub }, priv, 256));
  const { cek, nonce } = await chavesDeConteudo(segredo, base64url.decodificar('BTBZMqHH6r4Tts7J_aSIgg'), uaPub, asPub, msg.slice(0, 16));
  assert.equal(base64url.codificar(cek), 'oIhVW04MRdy2XN9CiKLxTg');
  assert.equal(base64url.codificar(nonce), '4h_95klXJ5E_qnoN');
});

test('Web Push: conteúdo cifrado e assinatura VAPID', async () => {
  const cel = await aparelho();
  const corpo = await cifrar(JSON.stringify({ titulo: 'Olá 🎂' }), cel.p256dh, cel.auth);
  assert.deepEqual(JSON.parse(await cel.decifrar(corpo)), { titulo: 'Olá 🎂' });

  const chaves = await gerarChavesVapid();
  assert.equal(base64url.decodificar(chaves.publica).length, 65);
  const jwt = await tokenVapid('https://fcm.googleapis.com/fcm/send/abc', chaves, 'mailto:x@exemplo.com', Date.UTC(2026, 11, 6));
  const [cab, carga, assinatura] = jwt.split('.');
  const dados = JSON.parse(new TextDecoder().decode(base64url.decodificar(carga)));
  assert.equal(dados.aud, 'https://fcm.googleapis.com');
  assert.equal(dados.sub, 'mailto:x@exemplo.com');
  const publica = await crypto.subtle.importKey('raw', base64url.decodificar(chaves.publica), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, publica, base64url.decodificar(assinatura), new TextEncoder().encode(`${cab}.${carga}`));
  assert.ok(ok, 'assinatura confere com a chave pública');

  assert.ok(enderecoValido('https://fcm.googleapis.com/fcm/send/abc'));
  assert.ok(enderecoValido('https://web.push.apple.com/QGx'));
  assert.ok(enderecoValido('https://updates.push.services.mozilla.com/wpush/v2/x'));
  assert.ok(!enderecoValido('https://exemplo.com/push'));
  assert.ok(!enderecoValido('http://fcm.googleapis.com/x'));
  assert.ok(!enderecoValido('https://fcm.googleapis.com.exemplo.com/x'));
});

function cliente(env) {
  let cookie = '';
  const chamar = async (caminho, metodo = 'GET', dados) => {
    const url = 'https://renova.exemplo/api/' + caminho;
    const r = await atenderApi(new Request(url, { method: metodo, headers: { 'content-type': 'application/json', cookie }, body: dados ? JSON.stringify(dados) : undefined }), env, caminho.split('/'));
    const c = r.headers.get('set-cookie');
    if (c) cookie = c.split(';')[0];
    return { status: r.status, corpo: await r.json() };
  };
  return { chamar };
}

test('cadastro, aviso no celular e por e-mail no dia do aniversário', async () => {
  esquecerBanco();
  const enviados = []; // pedidos aos serviços de push
  const emails = [];
  let respostaPush = 201;
  const env = {
    DB: bancoFalso(),
    PUSH_FETCH: async (url, opcoes) => { enviados.push({ url, opcoes }); return new Response(null, { status: respostaPush }); },
    EMAIL_FETCH: async (url, opcoes) => { emails.push({ url, corpo: JSON.parse(opcoes.body), cabecalhos: opcoes.headers }); return new Response('{}', { status: 201 }); },
  };
  const { chamar } = cliente(env);
  await chamar('conta/criar', 'POST', { nome: 'Rafa Lima', email: 'rafa@exemplo.com', senha: 'senha-forte-1', slug: 'rafa' });
  await chamar('conta/agenda/uso', 'PUT', { usa: false });

  // Cadastro pelo personal, com e sem aniversário
  let r = await chamar('alunos', 'POST', { nome: 'Ana Souza', whatsapp: '62911112222', modo: 'mensal', valor: 30000, diaVenc: 5, nascimento: { dia: 30, mes: 2 } });
  assert.equal(r.status, 400);
  assert.match(r.corpo.erro, /dia do aniversário/);
  const ana = (await chamar('alunos', 'POST', { nome: 'Ana Souza', whatsapp: '62911112222', modo: 'mensal', valor: 30000, diaVenc: 5, nascimento: mmddHoje })).corpo.id;
  const bia = (await chamar('alunos', 'POST', { nome: 'Bia Melo', whatsapp: '62933334444', modo: 'mensal', valor: 20000, diaVenc: 5 })).corpo.id;
  // Editar sem mandar o aniversário mantém; mandar vazio apaga
  await chamar(`alunos/${ana}`, 'PUT', { modo: 'mensal', valor: 30000, diaVenc: 5 });
  await chamar(`alunos/${bia}`, 'PUT', { modo: 'mensal', valor: 20000, diaVenc: 5, nascimento: '07-15' });
  r = await chamar('painel');
  const porNome = Object.fromEntries(r.corpo.alunos.map((a) => [a.nome, a]));
  assert.equal(porNome['Ana Souza'].nascimento, mmddHoje);
  assert.equal(porNome['Bia Melo'].nascimento, '07-15');
  assert.deepEqual(r.corpo.avisos, { email: true, emailDisponivel: false });
  await chamar(`alunos/${bia}`, 'PUT', { modo: 'mensal', valor: 20000, diaVenc: 5, nascimento: null });
  assert.equal((await chamar('painel')).corpo.alunos.find((a) => a.id === bia).nascimento, null);

  // Autocadastro pelo convite com aniversário (e aluno inativo não recebe aviso)
  r = await chamar('convite/rafa', 'POST', { nome: 'Caio Prado', whatsapp: '62955556666', aceite: true, nascimento: mmddHoje });
  assert.equal(r.status, 200);
  const carla = (await chamar('alunos', 'POST', { nome: 'Carla Dias', whatsapp: '62977778888', modo: 'mensal', valor: 20000, diaVenc: 5, nascimento: mmddHoje })).corpo.id;
  await chamar(`alunos/${carla}`, 'PUT', { modo: 'mensal', valor: 20000, diaVenc: 5, status: 'inativo' });

  // Inscrição das notificações
  const chave = (await chamar('notificacoes/chave')).corpo.chave;
  assert.equal(base64url.decodificar(chave).length, 65);
  assert.equal((await chamar('notificacoes/chave')).corpo.chave, chave, 'a chave fica guardada');
  const cel = await aparelho();
  r = await chamar('notificacoes', 'POST', { endpoint: 'https://exemplo.com/push/1', keys: { p256dh: cel.p256dh, auth: cel.auth } });
  assert.equal(r.status, 400, 'só serviços de push conhecidos');
  assert.equal((await chamar('notificacoes/teste', 'POST', {})).status, 400, 'sem aparelho inscrito');
  r = await chamar('notificacoes', 'POST', { endpoint: 'https://fcm.googleapis.com/fcm/send/aparelho-1', keys: { p256dh: cel.p256dh, auth: cel.auth }, aparelho: 'Android' });
  assert.equal(r.status, 200);
  await chamar('notificacoes', 'POST', { endpoint: 'https://fcm.googleapis.com/fcm/send/aparelho-1', keys: { p256dh: cel.p256dh, auth: cel.auth } }); // de novo: não duplica
  assert.equal(env.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM push_inscricoes').get().n, 1);

  // Teste de notificação
  r = await chamar('notificacoes/teste', 'POST', {});
  assert.equal(r.corpo.enviadas, 1);
  const teste = enviados.pop();
  assert.equal(teste.url, 'https://fcm.googleapis.com/fcm/send/aparelho-1');
  assert.match(teste.opcoes.headers.Authorization, new RegExp(`^vapid t=[\\w-]+\\.[\\w-]+\\.[\\w-]+, k=${chave}$`));
  assert.equal(teste.opcoes.headers['Content-Encoding'], 'aes128gcm');
  assert.match(JSON.parse(await cel.decifrar(teste.opcoes.body)).titulo, /Avisos de aniversário ligados/);

  // Rotina do dia: sem e-mail configurado, só a notificação
  let resumo = await avisosDoDia(env);
  assert.equal(resumo.personais, 1);
  assert.equal(resumo.notificacoes, 1);
  assert.equal(resumo.emails, 0);
  const aviso = JSON.parse(await cel.decifrar(enviados.pop().opcoes.body));
  assert.equal(aviso.titulo, '🎂 Hoje tem 2 aniversariantes: Ana e Caio');
  assert.equal(aviso.url, '/painel?aniversario=' + hoje);

  // Rodando de novo no mesmo dia não repete a notificação; com o e-mail configurado, ele sai uma vez
  env.BREVO_API_KEY = 'chave-teste';
  env.EMAIL_REMETENTE = 'avisos@exemplo.com';
  resumo = await avisosDoDia(env);
  assert.equal(enviados.length, 0);
  assert.equal(resumo.emails, 1);
  const email = emails.pop();
  assert.equal(email.url, 'https://api.brevo.com/v3/smtp/email');
  assert.equal(email.cabecalhos['api-key'], 'chave-teste');
  assert.equal(email.corpo.sender.email, 'avisos@exemplo.com');
  assert.deepEqual(email.corpo.to, [{ email: 'rafa@exemplo.com', name: 'Rafa Lima' }]);
  assert.match(email.corpo.subject, /Ana e Caio/);
  assert.match(email.corpo.htmlContent, /wa\.me\/5562911112222\?text=Feliz%20anivers/);
  assert.doesNotMatch(email.corpo.htmlContent, /Carla/, 'inativo fica de fora');
  assert.equal((await avisosDoDia(env)).emails, 0, 'um e-mail por dia');

  // Personal desliga o e-mail
  assert.equal((await chamar('conta/avisos', 'PUT', { email: 'sim' })).status, 400);
  await chamar('conta/avisos', 'PUT', { email: false });
  assert.equal((await chamar('painel')).corpo.avisos.email, false);
  assert.deepEqual((await chamar('painel')).corpo.avisos, { email: false, emailDisponivel: true });

  // No dia seguinte, aparelho que não existe mais (410) sai da lista
  respostaPush = 410;
  env.DB.sqlite.exec('DELETE FROM avisos_enviados');
  resumo = await avisosDoDia(env);
  assert.equal(resumo.notificacoes, 0);
  assert.equal(env.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM push_inscricoes').get().n, 0);
  assert.equal(emails.length, 0, 'e-mail desligado');

  // Desinscrever
  respostaPush = 201;
  await chamar('notificacoes', 'POST', { endpoint: 'https://fcm.googleapis.com/fcm/send/aparelho-2', keys: { p256dh: cel.p256dh, auth: cel.auth } });
  await chamar('notificacoes', 'DELETE', { endpoint: 'https://fcm.googleapis.com/fcm/send/aparelho-2' });
  assert.equal(env.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM push_inscricoes').get().n, 0);
});
