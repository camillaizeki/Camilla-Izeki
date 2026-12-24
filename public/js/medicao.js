// Medição de visitas e conversões.
// Google Analytics: só audiência, por legítimo interesse (LGPD); a pessoa desliga na Política de privacidade.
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

// Na página vazia de conversão (medicao.html), a visita não conta de novo: { visita: false }.
export function carregar({ visita = true } = {}) {
  if (carregada || desligou()) return carregada;
  if (GA4_ID) {
    carregada = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    // Só medição: sem sinais nem personalização de anúncios.
    window.gtag('config', GA4_ID, { send_page_view: visita, allow_google_signals: false, allow_ad_personalization_signals: false });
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

// Botão da Política de privacidade para desligar (ou religar) o Google Analytics neste navegador.
export function botaoDeMedicao(botao, situacao) {
  if (!GA4_ID) return;
  const mostrar = () => {
    botao.textContent = desligou() ? 'Ligar a medição' : 'Desligar a medição';
    situacao.textContent = desligou() ? 'A medição está desligada neste navegador.' : '';
  };
  botao.addEventListener('click', () => {
    const r = desligou() ? 'sim' : 'nao';
    try {
      localStorage.setItem(CHAVE, r);
    } catch {
      situacao.textContent = 'Este navegador não deixa guardar a sua escolha. Saia da navegação anônima e tente de novo.';
      return;
    }
    if (r === 'nao') apagarCookies();
    mostrar();
  });
  mostrar();
  botao.hidden = false;
}
