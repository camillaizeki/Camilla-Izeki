// Entrada do app na Cloudflare Workers.
// Arquivos de public/ são servidos direto; o que não for arquivo cai aqui.
import { atenderApi } from './api.js';
import { entregarPagina } from '../lib/pagina.js';
import { avisosDoDia } from '../lib/avisos.js';
import { entregarVideo } from '../lib/video.js';
import { fazerBackup } from '../lib/backup.js';

// wrangler.jsonc. Na Cloudflare, os dias da semana vão de 1 (domingo) a 7; SUN evita confusão.
const CRON_AVISOS = '0 11 * * *';

// Link curto do perfil do Instagram: abre a página de vendas já com a origem da visita.
const LINK_INSTA = '/?utm_source=instagram&utm_medium=bio&utm_content=bio';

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

    // Aceita /Insta também: há teclado que põe maiúscula sozinho.
    if (partes.length === 1 && partes[0].toLowerCase() === 'insta') {
      return Response.redirect(new URL(LINK_INSTA, url).href, 302);
    }

    // Endereços bonitos: /c/<link do personal>, /a/<código do aluno> e /p/<código da proposta>
    if (request.method === 'GET' && partes.length === 2) {
      if (partes[0] === 'video') return entregarVideo(request, env, partes[1]);
      if (partes[0] === 'c') return entregarPagina({ request, env }, '/convite');
      if (partes[0] === 'a') return entregarPagina({ request, env }, '/aluno');
      if (partes[0] === 'p') return entregarPagina({ request, env }, '/proposta');
    }

    return env.ASSETS.fetch(request);
  },

  // Agendamento diário (wrangler.jsonc, "triggers"): aviso de aniversário dos alunos no celular.
  // Cada agendamento roda separado: domingo de madrugada, a cópia de segurança; todo dia, os avisos.
  async scheduled(evento, env, ctx) {
    if (evento.cron !== CRON_AVISOS) {
      ctx.waitUntil(fazerBackup(env).then((r) => console.log('backup', JSON.stringify(r))));
      return;
    }
    ctx.waitUntil(avisosDoDia(env, { agora: evento.scheduledTime }).then((r) => console.log('avisos do dia', JSON.stringify(r))));
  },
};
