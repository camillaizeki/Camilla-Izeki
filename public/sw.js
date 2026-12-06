// Service worker mínimo: existe para o painel poder ser instalado na tela de início,
// para receber comprovantes compartilhados pelo WhatsApp (Android) e para mostrar as notificações
// (aviso de aniversário dos alunos).
// Não guarda nada em cache, então cada publicação nova aparece na hora.
importScripts('/comprovante/sw-compartilhamento.js');
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (evento) => evento.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});

self.addEventListener('push', (evento) => {
  let dados = {};
  try {
    dados = evento.data ? evento.data.json() : {};
  } catch {
    dados = { corpo: evento.data?.text() };
  }
  evento.waitUntil(
    self.registration.showNotification(dados.titulo || 'Renova.AI', {
      body: dados.corpo || '',
      icon: '/icones/icone-192.png',
      badge: '/icones/favicon-48.png',
      tag: dados.tag || 'renova',
      renotify: true,
      lang: 'pt-BR',
      data: { url: dados.url || '/painel' },
    })
  );
});

// Toque na notificação: abre o painel (ou traz para a frente o que já estiver aberto).
self.addEventListener('notificationclick', (evento) => {
  evento.notification.close();
  const destino = new URL(evento.notification.data?.url || '/painel', self.location.origin).href;
  evento.waitUntil((async () => {
    const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const painel = janelas.find((j) => new URL(j.url).pathname === '/painel');
    if (painel) {
      await painel.focus();
      if ('navigate' in painel) return painel.navigate(destino).catch(() => {});
      return;
    }
    return self.clients.openWindow(destino);
  })());
});
