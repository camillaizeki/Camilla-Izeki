// Medição de visitas e conversões, só com o aceite da pessoa (LGPD).
// Google Analytics ligado. Para ligar o Meta Pixel, preencha o código e publique junto o aviso da página e a Política de privacidade (docs/11, seção 11.12).
// Ferramenta com código vazio não é carregada; com os dois vazios, o aviso não aparece.
export const GA4_ID = 'G-VMB884YPQW';
export const META_PIXEL_ID = ''; // ex.: 123456789012345

const CHAVE = 'renova-medicao'; // 'sim' ou 'nao'
const ligada = !!(GA4_ID || META_PIXEL_ID);
let carregada = false;

function resposta() {
  try {
    return localStorage.getItem(CHAVE);
  } catch {
    return null;
  }
}

const script = (src) => {
  const s = document.createElement('script');
  s.async = true;
  s.src = src;
  document.head.append(s);
};

export function carregar() {
  if (carregada || !ligada || resposta() !== 'sim') return carregada;
  carregada = true;
  if (GA4_ID) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    // Só medição: sem sinais nem personalização de anúncios.
    window.gtag('config', GA4_ID, { allow_google_signals: false, allow_ad_personalization_signals: false });
    script('https://www.googletagmanager.com/gtag/js?id=' + GA4_ID);
  }
  if (META_PIXEL_ID) {
    const f = (window.fbq = function fbq(...a) { f.callMethod ? f.callMethod(...a) : f.queue.push(a); });
    window._fbq = f;
    Object.assign(f, { push: f, loaded: true, version: '2.0', queue: [] });
    script('https://connect.facebook.net/en_US/fbevents.js');
    f('set', 'autoConfig', false, META_PIXEL_ID); // nada de coletar botões e campos sozinho
    f('init', META_PIXEL_ID);
    f('track', 'PageView');
  }
  return true;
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
  if (META_PIXEL_ID) window.fbq('track', meta, dados);
}

// Chamada pelo painel. Os códigos do Google e da Meta não entram no painel, onde há dados de alunos:
// o evento é enviado por uma página vazia (medicao.html), que só recebe o nome dele.
export function registrarConversao(evento) {
  if (!ligada || resposta() !== 'sim') return;
  const quadro = document.createElement('iframe');
  quadro.hidden = true;
  quadro.title = 'Medição';
  quadro.src = '/medicao?evento=' + evento;
  document.body.append(quadro);
  setTimeout(() => quadro.remove(), 15000);
}

export function iniciarMedicao() {
  if (!ligada) return;
  const caixa = document.getElementById('consentimento');
  const rever = document.getElementById('rever-medicao');
  rever.hidden = false;
  rever.addEventListener('click', () => { caixa.hidden = false; caixa.querySelector('button').focus(); });
  caixa.addEventListener('click', (e) => {
    const r = e.target.dataset.resposta;
    if (!r) return;
    try {
      localStorage.setItem(CHAVE, r);
    } catch { /* sem armazenamento: pergunta de novo na próxima visita */ }
    caixa.hidden = true;
    if (r === 'nao' && carregada) return location.reload(); // tira da página o que já tinha carregado
    carregar();
  });
  if (resposta()) carregar();
  else caixa.hidden = false;
}
