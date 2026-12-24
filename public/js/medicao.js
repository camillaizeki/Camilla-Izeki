// Medição de visitas e conversões.
// Google Analytics: só audiência, por legítimo interesse (LGPD); a pessoa desliga em "Preferências de medição", no pé da página.
// Meta Pixel: serve a publicidade, então só carrega com aceite. Está desligado; para ligar, siga docs/11, seção 11.12.
export const GA4_ID = 'G-VMB884YPQW';
export const META_PIXEL_ID = ''; // ex.: 123456789012345

const CHAVE = 'renova-medicao'; // 'nao' = a pessoa desligou o Google Analytics
const CHAVE_ANUNCIOS = 'renova-anuncios'; // 'sim' = a pessoa aceitou o Meta Pixel
let carregada = false;
let pixel = false;

function ler(chave) {
  try {
    return localStorage.getItem(chave);
  } catch {
    return null;
  }
}
const desligou = () => ler(CHAVE) === 'nao';

const script = (src) => {
  const s = document.createElement('script');
  s.async = true;
  s.src = src;
  document.head.append(s);
};

export function carregar() {
  if (carregada || desligou()) return carregada;
  if (GA4_ID) {
    carregada = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    // Só medição: sem sinais nem personalização de anúncios.
    window.gtag('config', GA4_ID, { allow_google_signals: false, allow_ad_personalization_signals: false });
    script('https://www.googletagmanager.com/gtag/js?id=' + GA4_ID);
  }
  if (META_PIXEL_ID && ler(CHAVE_ANUNCIOS) === 'sim') {
    carregada = pixel = true;
    const f = (window.fbq = function fbq(...a) { f.callMethod ? f.callMethod(...a) : f.queue.push(a); });
    window._fbq = f;
    Object.assign(f, { push: f, loaded: true, version: '2.0', queue: [] });
    script('https://connect.facebook.net/en_US/fbevents.js');
    f('set', 'autoConfig', false, META_PIXEL_ID); // nada de coletar botões e campos sozinho
    f('init', META_PIXEL_ID);
    f('track', 'PageView');
  }
  return carregada;
}

// Nome do evento no app: [Google Analytics, Meta Pixel]
const EVENTOS = {
  testar: ['clique_testar', 'Lead'],
  ver_planos: ['clique_ver_planos', 'ViewContent'],
  assinar: ['clique_assinar', 'AddToCart'],
  instalar: ['clique_instalar', 'CustomizeProduct'],
  contato: ['clique_contato', 'Contact'],
  cadastro: ['sign_up', 'CompleteRegistration'],
  assinatura: ['assinatura_paga', 'Subscribe'],
};

export function medir(evento, dados = {}) {
  if (!carregada || !EVENTOS[evento]) return;
  const [ga, meta] = EVENTOS[evento];
  if (GA4_ID) window.gtag('event', ga, { ...dados, transport_type: 'beacon' });
  if (pixel) window.fbq('track', meta, dados);
}

// Chamada pelo painel. Os códigos do Google e da Meta não entram no painel, onde há dados de alunos:
// o evento é enviado por uma página vazia (medicao.html), que só recebe o nome dele.
// Vale só para quem foi medido na página de vendas neste navegador (cookie _ga) e não desligou.
export function registrarConversao(evento) {
  if (desligou() || !/(^|; )_ga=/.test(document.cookie)) return;
  const quadro = document.createElement('iframe');
  quadro.hidden = true;
  quadro.title = 'Medição';
  quadro.src = '/medicao?evento=' + evento;
  document.body.append(quadro);
  setTimeout(() => quadro.remove(), 15000);
}

function apagarCookies() {
  const partes = location.hostname.split('.');
  for (const nome of document.cookie.split('; ').map((c) => c.split('=')[0]).filter((n) => /^_ga(_|$)/.test(n))) {
    document.cookie = `${nome}=; Max-Age=0; path=/`;
    for (let i = 0; i < partes.length - 1; i++) document.cookie = `${nome}=; Max-Age=0; path=/; domain=.${partes.slice(i).join('.')}`;
  }
}

export function iniciarMedicao() {
  if (!GA4_ID) return;
  carregar();
  // Nada aparece sozinho: a caixa abre pelo botão no pé da página.
  const caixa = document.getElementById('preferencias-medicao');
  const rever = document.getElementById('rever-medicao');
  rever.hidden = false;
  rever.addEventListener('click', () => { caixa.hidden = false; caixa.querySelector('button').focus(); });
  caixa.addEventListener('click', (e) => {
    const r = e.target.dataset.resposta;
    if (!r) return;
    try {
      localStorage.setItem(CHAVE, r);
    } catch { /* sem armazenamento: vale só para esta visita */ }
    caixa.hidden = true;
    rever.focus();
    window['ga-disable-' + GA4_ID] = r === 'nao'; // o próprio Google Analytics para de enviar
    if (r === 'nao') apagarCookies();
    else carregar();
  });
}
