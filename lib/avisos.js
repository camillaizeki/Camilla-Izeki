// Aviso diário de aniversário dos alunos: notificação no celular (Web Push) e e-mail para o personal.
// Roda uma vez por dia pelo agendamento da Cloudflare (Cron Trigger, 8h de Brasília), e cada personal
// recebe no máximo um aviso por canal por dia, mesmo que o agendamento rode de novo.
// No app, o aniversariante aparece em destaque na tela Início o dia todo (isso não depende deste arquivo).
import { prepararBanco } from './banco.js';
import { hojeBR, dataISO } from './jornada.js';
import { temAcesso } from './assinatura.js';
import { chavesVapid, enviarPush } from './webpush.js';
import { textoDoAviso, mensagemParabens, juntarNomes } from '../public/js/aniversario.js';

export const CONTATO_PADRAO = 'izekicamilla@gmail.com';

// ---------- E-mail ----------
// A Cloudflare só envia e-mail para qualquer endereço no plano pago e com domínio próprio, então o envio usa
// um serviço com plano gratuito: Brevo (300 e-mails por dia; BREVO_API_KEY) ou Resend (RESEND_API_KEY).
// O remetente (EMAIL_REMETENTE) precisa estar confirmado no serviço escolhido.

export const emailConfigurado = (env) => !!(env.BREVO_API_KEY || env.RESEND_API_KEY);

export async function enviarEmail(env, { para, nome, assunto, html, textoSimples }) {
  const remetente = env.EMAIL_REMETENTE || CONTATO_PADRAO;
  const buscar = env.EMAIL_FETCH || fetch;
  let resposta;
  if (env.BREVO_API_KEY) {
    resposta = await buscar('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: 'Renova.AI', email: remetente },
        to: [{ email: para, ...(nome && { name: nome }) }],
        subject: assunto,
        htmlContent: html,
        textContent: textoSimples,
      }),
    });
  } else if (env.RESEND_API_KEY) {
    resposta = await buscar('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: `Renova.AI <${remetente}>`, to: [para], subject: assunto, html, text: textoSimples }),
    });
  } else {
    throw new Error('Envio de e-mail não configurado.');
  }
  if (!resposta.ok) throw new Error(`O serviço de e-mail respondeu ${resposta.status}.`);
}

const escapar = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// E-mail do dia: um botão de WhatsApp com a mensagem pronta para cada aniversariante.
export function emailDeAniversario(personal, alunos, origem) {
  const { titulo } = textoDoAviso(alunos.map((a) => a.nome));
  const linhas = alunos.map((a) => {
    const link = `https://wa.me/${a.whatsapp}?text=${encodeURIComponent(mensagemParabens(a.nome, personal.nome))}`;
    return `<tr><td style="padding:14px 0;border-top:1px solid #dde8e5">
      <p style="margin:0 0 10px;font-size:16px;font-weight:700;color:#0f2a27">${escapar(a.nome)}</p>
      <a href="${escapar(link)}" style="display:inline-block;padding:12px 18px;border-radius:12px;background:#00796a;color:#ffffff;font-weight:700;text-decoration:none">Mandar parabéns no WhatsApp</a>
    </td></tr>`;
  }).join('');
  const html = `<!DOCTYPE html><html lang="pt-BR"><body style="margin:0;background:#f4f8f7;font-family:Arial,Helvetica,sans-serif;color:#0f2a27">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:460px;background:#ffffff;border-radius:18px;padding:24px">
    <tr><td><p style="margin:0;font-size:13px;font-weight:700;color:#00796a">Renova.AI</p>
      <h1 style="margin:8px 0 6px;font-size:22px;line-height:1.25">${escapar(titulo)}</h1>
      <p style="margin:0 0 8px;color:#52645f;font-size:14px">Oi, ${escapar(personal.nome.trim().split(/\s+/)[0])}! Um parabéns no dia faz o aluno se sentir lembrado. A mensagem já vai pronta: é só revisar e enviar.</p>
    </td></tr>
    ${linhas}
    <tr><td style="padding-top:16px;border-top:1px solid #dde8e5">
      <a href="${escapar(origem)}/painel" style="color:#00796a;font-weight:700;font-size:14px">Abrir o painel</a>
      <p style="margin:12px 0 0;color:#52645f;font-size:12px">Você recebe este aviso porque usa o Renova.AI. Para parar, desligue "Aviso por e-mail" na aba Conta.</p>
    </td></tr>
  </table></td></tr></table></body></html>`;
  const textoSimples = [
    titulo,
    '',
    ...alunos.map((a) => `${a.nome}: https://wa.me/${a.whatsapp}?text=${encodeURIComponent(mensagemParabens(a.nome, personal.nome))}`),
    '',
    `Painel: ${origem}/painel`,
    'Para parar de receber, desligue "Aviso por e-mail" na aba Conta.',
  ].join('\n');
  return { assunto: titulo, html, textoSimples };
}

// ---------- Notificação no celular ----------

// Manda a notificação para todos os aparelhos do personal. Inscrições que não existem mais são apagadas.
export async function notificarPersonal(env, db, personalId, dados) {
  const inscricoes = (await db.prepare('SELECT * FROM push_inscricoes WHERE personal_id = ?').bind(personalId).all()).results || [];
  if (!inscricoes.length) return { enviadas: 0, aparelhos: 0 };
  const chaves = await chavesVapid(env, db);
  const contato = 'mailto:' + (env.EMAIL_CONTATO || CONTATO_PADRAO);
  let enviadas = 0;
  for (const i of inscricoes) {
    try {
      const status = await enviarPush(i, dados, { chaves, contato, buscar: env.PUSH_FETCH || fetch });
      if (status === 404 || status === 410) await db.prepare('DELETE FROM push_inscricoes WHERE id = ?').bind(i.id).run();
      else if (status >= 200 && status < 300) enviadas++;
      else console.error('push respondeu', status);
    } catch (e) {
      console.error('push falhou', e);
    }
  }
  return { enviadas, aparelhos: inscricoes.length };
}

// Marca o aviso como enviado; devolve false se já tinha sido enviado hoje (o agendamento rodou de novo).
async function reservar(db, personalId, data, canal) {
  const r = await db.prepare('INSERT INTO avisos_enviados (personal_id, data, canal) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(personalId, data, canal).run();
  return r.meta.changes > 0;
}
const liberar = (db, personalId, data, canal) => db.prepare('DELETE FROM avisos_enviados WHERE personal_id = ? AND data = ? AND canal = ?').bind(personalId, data, canal).run();

// ---------- Rotina do dia ----------

export async function avisosDoDia(env, { agora = Date.now(), origem = env.APP_URL || 'https://renova-ai.apprenova.workers.dev' } = {}) {
  const db = env.DB;
  await prepararBanco(db);
  const h = hojeBR(agora);
  const hoje = dataISO(h);
  const datas = [hoje.slice(5)];
  // 29 de fevereiro comemora no dia 28 quando o ano não é bissexto.
  const bissexto = (h.ano % 4 === 0 && h.ano % 100 !== 0) || h.ano % 400 === 0;
  if (hoje.slice(5) === '02-28' && !bissexto) datas.push('02-29');
  const alunos = (await db
    .prepare(`SELECT id, personal_id, nome, whatsapp FROM alunos WHERE status != 'inativo' AND nascimento IN (${datas.map(() => '?').join(', ')}) ORDER BY nome COLLATE NOCASE`)
    .bind(...datas)
    .all()).results || [];
  const porPersonal = new Map();
  for (const a of alunos) {
    if (!porPersonal.has(a.personal_id)) porPersonal.set(a.personal_id, []);
    porPersonal.get(a.personal_id).push(a);
  }
  const resumo = { data: hoje, personais: 0, notificacoes: 0, emails: 0 };
  for (const [personalId, lista] of porPersonal) {
    const p = await db.prepare('SELECT * FROM personais WHERE id = ?').bind(personalId).first();
    if (!p || !temAcesso(p, new Date(agora))) continue; // conta suspensa ou plano vencido: sem aviso
    resumo.personais++;
    const nomes = lista.map((a) => a.nome);
    const { titulo, corpo } = textoDoAviso(nomes);

    if (await reservar(db, personalId, hoje, 'push')) {
      const r = await notificarPersonal(env, db, personalId, { titulo, corpo, url: '/painel?aniversario=' + hoje, tag: 'aniversario-' + hoje });
      resumo.notificacoes += r.enviadas;
      if (r.aparelhos && !r.enviadas) await liberar(db, personalId, hoje, 'push');
    }

    if (p.aviso_email !== 0 && emailConfigurado(env) && (await reservar(db, personalId, hoje, 'email'))) {
      try {
        const email = emailDeAniversario(p, lista, origem);
        await enviarEmail(env, { para: p.email, nome: p.nome, ...email });
        resumo.emails++;
      } catch (e) {
        console.error('e-mail de aniversário falhou', juntarNomes(nomes), e);
        await liberar(db, personalId, hoje, 'email');
      }
    }
  }
  // Limpa o controle de envios com mais de 60 dias.
  await db.prepare('DELETE FROM avisos_enviados WHERE data < ?').bind(dataISO(hojeBR(agora - 60 * 864e5))).run();
  return resumo;
}
