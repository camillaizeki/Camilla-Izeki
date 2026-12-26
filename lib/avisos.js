// Aviso diário de aniversário dos alunos: notificação no celular (Web Push) para o personal.
// Roda uma vez por dia pelo agendamento da Cloudflare (Cron Trigger, 8h de Brasília), e cada personal
// recebe no máximo um aviso por dia, mesmo que o agendamento rode de novo.
// Vários aniversariantes no mesmo dia viram uma notificação só, com todos os nomes.
// No app, o aniversariante aparece em destaque na tela Início o dia todo (isso não depende deste arquivo).
import { prepararBanco } from './banco.js';
import { hojeBR, dataISO } from './jornada.js';
import { temAcesso } from './assinatura.js';
import { chavesVapid, enviarPush } from './webpush.js';
import { textoDoAviso } from '../public/js/aniversario.js';

export const CONTATO_PADRAO = 'app.renova.ai@gmail.com';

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

export async function avisosDoDia(env, { agora = Date.now() } = {}) {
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
  const resumo = { data: hoje, personais: 0, notificacoes: 0 };
  for (const [personalId, lista] of porPersonal) {
    const p = await db.prepare('SELECT * FROM personais WHERE id = ?').bind(personalId).first();
    if (!p || !temAcesso(p, new Date(agora))) continue; // conta suspensa ou plano vencido: sem aviso
    resumo.personais++;
    const { titulo, corpo } = textoDoAviso(lista.map((a) => a.nome));

    if (await reservar(db, personalId, hoje, 'push')) {
      const r = await notificarPersonal(env, db, personalId, { titulo, corpo, url: '/painel?aniversario=' + hoje, tag: 'aniversario-' + hoje });
      resumo.notificacoes += r.enviadas;
      if (r.aparelhos && !r.enviadas) await liberar(db, personalId, hoje, 'push');
    }
  }
  // Limpa o controle de envios com mais de 60 dias.
  await db.prepare('DELETE FROM avisos_enviados WHERE data < ?').bind(dataISO(hojeBR(agora - 60 * 864e5))).run();
  // Registros de acesso: o Marco Civil pede 6 meses. Passado o prazo, saem.
  const limiteAcessos = new Date(agora);
  limiteAcessos.setUTCMonth(limiteAcessos.getUTCMonth() - 6);
  await db.prepare('DELETE FROM acessos WHERE em < ?').bind(limiteAcessos.toISOString()).run();
  return resumo;
}
