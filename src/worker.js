// Entrada do app na Cloudflare Workers.
// Arquivos de public/ são servidos direto; o que não for arquivo cai aqui.
import { atenderApi } from './api.js';
import { entregarPagina } from '../lib/pagina.js';
import { avisosDoDia } from '../lib/avisos.js';
import { fazerBackup } from '../lib/backup.js';

const CRON_BACKUP = '0 6 * * 0'; // wrangler.jsonc

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const partes = url.pathname.split('/').filter(Boolean);

    if (partes[0] === 'api') return atenderApi(request, env, partes.slice(1));

    // Comprovante compartilhado pelo WhatsApp (Android). Quem recebe o arquivo é o service worker,
    // no próprio celular; se ele ainda não estiver instalado, o pedido chega aqui. O arquivo não é
    // lido: o personal volta ao painel e escolhe o comprovante por lá.
    if (url.pathname === '/comprovante') {
      return Response.redirect(new URL('/painel?comprovante=reenviar', url).href, 303);
    }

    // Endereços bonitos: /c/<link do personal>, /a/<código do aluno> e /p/<código da proposta>
    if (request.method === 'GET' && partes.length === 2) {
      if (partes[0] === 'c') return entregarPagina({ request, env }, '/convite');
      if (partes[0] === 'a') return entregarPagina({ request, env }, '/aluno');
      if (partes[0] === 'p') return entregarPagina({ request, env }, '/proposta');
    }

    return env.ASSETS.fetch(request);
  },

  // Agendamento diário (wrangler.jsonc, "triggers"): aviso de aniversário dos alunos no celular.
  // Cada agendamento roda separado: domingo de madrugada, a cópia de segurança; todo dia, os avisos.
  async scheduled(evento, env, ctx) {
    if (evento.cron === CRON_BACKUP) {
      ctx.waitUntil(fazerBackup(env).then((r) => console.log('backup', JSON.stringify(r))));
      return;
    }
    ctx.waitUntil(avisosDoDia(env, { agora: evento.scheduledTime }).then((r) => console.log('avisos do dia', JSON.stringify(r))));
  },
};
