// Convite para o personal colocar o painel na tela de início do celular (PWA), sem loja de apps.
// O botão "Instalar o app" aparece sempre que o app não está instalado neste aparelho:
// - Android e computador (Chrome, Edge): abre o pedido de instalação do próprio navegador;
// - iPhone/iPad, ou quando o navegador não oferece o pedido: abre o passo a passo;
// - navegador de rede social: leva para o Chrome (Android) ou explica como abrir no Safari (iPhone).
import { el, icone } from './comum.js';

const CHAVE_INSTALADO = 'renova-instalado';

let pedido = null; // evento beforeinstallprompt guardado para usar no toque do botão
let passosAbertos = false;
let redesenhar = () => {};

const ua = navigator.userAgent;
export const ehIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const ehAndroid = /Android/i.test(ua);
// Navegadores dentro de outros apps (Instagram, Facebook etc.) não deixam instalar.
export const dentroDeApp = /Instagram|FBAN|FBAV|TikTok|musical_ly|BytedanceWebview|Line\/|; wv\)/i.test(ua);

// No Android, abre a página no Chrome a partir do navegador do Instagram e parecidos.
export const linkChrome = (caminho) =>
  `intent://${location.host}${caminho}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(location.origin + caminho)};end`;

const abertoComoApp = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

function marcar(valor) {
  try {
    if (valor) localStorage.setItem(CHAVE_INSTALADO, '1');
    else localStorage.removeItem(CHAVE_INSTALADO);
  } catch { /* sem armazenamento: o convite continua aparecendo no navegador */ }
}

// No navegador não há como perguntar se o ícone existe. No Android e no computador, o app aberto pelo ícone deixa a
// marca, que o navegador enxerga. No iPhone o armazenamento é separado, então o convite segue aparecendo no Safari.
export function instalado() {
  if (abertoComoApp()) return true;
  try {
    return localStorage.getItem(CHAVE_INSTALADO) === '1';
  } catch {
    return false;
  }
}

const podeInstalar = () => !instalado() && (ehIOS || ehAndroid || !!pedido);

export function iniciarInstalacao(aoMudar) {
  redesenhar = aoMudar;
  if (abertoComoApp()) marcar(true);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  window.addEventListener('beforeinstallprompt', (evento) => {
    evento.preventDefault();
    pedido = evento;
    marcar(false); // o navegador só oferece quando não está instalado (ou foi removido)
    redesenhar();
  });
  window.addEventListener('appinstalled', () => {
    pedido = null;
    marcar(true);
    redesenhar();
  });
}

// Abre o pedido do navegador. Devolve false quando não há pedido, para quem chamou mostrar o passo a passo.
export async function instalarAgora() {
  if (!pedido) return false;
  const atual = pedido;
  pedido = null; // cada pedido só pode ser usado uma vez
  await atual.prompt();
  await atual.userChoice.catch(() => null);
  redesenhar();
  return true;
}

function passos() {
  if (dentroDeApp && ehIOS) {
    return el('p', { class: 'pequeno' }, 'Toque no menu ', el('span', { class: 'tecla' }, '⋯'), ' no canto desta tela e escolha ', el('strong', {}, 'Abrir no navegador externo'), '. No Safari, toque de novo em Instalar o app.');
  }
  if (ehIOS) {
    return el('ol', { class: 'passos' },
      el('li', {}, 'Toque nos ', el('span', { class: 'tecla' }, '•••'), ' do Safari e em ', el('span', { class: 'tecla' }, icone('compartilhar', { tamanho: 16 }), 'Compartilhar'), '. Em alguns iPhones, ele já aparece na barra.'),
      el('li', {}, 'Toque em ', el('strong', {}, 'Ver Mais'), ' (ou role a lista) e escolha ', el('strong', {}, 'Adicionar à Tela de Início'), '.'),
      el('li', {}, 'Toque em ', el('strong', {}, 'Adicionar'), '.')
    );
  }
  return el('ol', { class: 'passos' },
    el('li', {}, 'Toque no menu ', el('span', { class: 'tecla' }, '⋮'), ' do navegador.'),
    el('li', {}, 'Escolha ', el('strong', {}, 'Instalar app'), ' ou ', el('strong', {}, 'Adicionar à tela inicial'), '.')
  );
}

function botao() {
  if (dentroDeApp && ehAndroid) return el('a', { class: 'botao lima', href: linkChrome('/painel') }, 'Abrir no Chrome para instalar');
  return el('button', {
    class: 'botao lima',
    'aria-expanded': String(passosAbertos),
    onclick: async () => {
      if (await instalarAgora()) return;
      passosAbertos = !passosAbertos;
      redesenhar();
    },
  }, 'Instalar o app');
}

function cartao() {
  return el('section', { class: 'cartao instalar', 'aria-label': 'Instalar o Renova.AI' },
    el('div', { class: 'linha topo' },
      el('img', { src: '/icones/icone-192.png', alt: '', width: '48', height: '48', class: 'instalar-icone' }),
      el('div', { class: 'cresce coluna', style: 'gap: 4px' },
        el('h3', {}, 'Deixe o Renova.AI na tela inicial'),
        el('p', { class: 'pequeno suave' }, 'Abre com um toque, quase não ocupa memória e nunca pede atualização.')
      )
    ),
    botao(),
    passosAbertos && passos()
  );
}

// Aviso no topo do painel: fica até o app estar instalado.
export function avisoInstalar() {
  return podeInstalar() ? cartao() : null;
}

// Seção da aba Conta.
export function secaoInstalar() {
  if (instalado()) return el('p', { class: 'pequeno suave' }, 'O Renova.AI já está na tela de início deste aparelho.');
  return avisoInstalar();
}
