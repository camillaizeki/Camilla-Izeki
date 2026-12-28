// Página de vendas (/): preços em dia, instruções para o aparelho da pessoa, barra fixa e medição.
import { dentroDeApp, ehAndroid, ehIOS, iniciarInstalacao, instalado, instalarAgora, linkChrome } from './instalar.js';
import { carregar, medir } from './medicao.js';

// Os valores do HTML são os do lançamento. Se a administração mudar os preços ou os dias de teste, a página acompanha.
async function atualizarPrecos() {
  const r = await fetch('/api/planos');
  if (!r.ok) return;
  const { diasTeste, planos } = await r.json();
  const reais = (c) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const por = (seletor, texto, base = document) => base.querySelectorAll(seletor).forEach((n) => { n.textContent = texto; });
  if (diasTeste > 1) por('[data-dias]', diasTeste);
  por('[data-desconto]', planos.descontoPix);
  document.querySelectorAll('[data-plano]').forEach((cartao) => {
    const p = planos[cartao.dataset.plano];
    por('[data-cartao]', reais(p.cartao), cartao);
    por('[data-mes]', reais(p.porMes), cartao);
    por('[data-pix]', reais(p.pix), cartao);
    por('[data-economia]', reais(p.economia), cartao);
  });
}
atualizarPrecos().catch(() => { /* sem conexão: ficam os valores do HTML */ });

// Instalação: no celular fica aberto só o passo a passo do aparelho da pessoa, e o botão instala direto quando o navegador deixa.
const aparelhos = document.getElementById('aparelhos');
const passos = (qual) => aparelhos.querySelector(`[data-aparelho="${qual}"]`);
if (ehIOS || ehAndroid) {
  const [meu, outro] = ehIOS ? ['iphone', 'android'] : ['android', 'iphone'];
  aparelhos.prepend(passos(meu));
  passos(outro).open = false;
}
// Os vídeos (sem som) tocam sozinhos quando aparecem na tela e param quando saem dela.
// Quem pediu menos animação no aparelho vê a imagem parada e toca no botão se quiser.
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const cinema = new IntersectionObserver((itens) => itens.forEach(({ isIntersecting, target }) => {
    if (isIntersecting) target.play().catch(() => { /* o navegador não deixou: ficam os controles */ });
    else target.pause();
  }), { threshold: 0.4 });
  aparelhos.querySelectorAll('video').forEach((v) => cinema.observe(v));
}
const acao = document.getElementById('instalar-acao');
// Aviso no topo: quem chega pelo Instagram não encontra a opção de instalar, então ele diz o próximo passo daquele aparelho.
const faixa = document.getElementById('faixa-instalar');
let faixaFechada = false; // vale só para esta visita: a faixa volta sempre que a página é aberta
function mostrarFaixa() {
  const caso = (ehIOS ? 'iphone' : 'android') + (dentroDeApp ? '-rede' : '');
  faixa.hidden = instalado() || faixaFechada || !(ehIOS || ehAndroid);
  faixa.querySelectorAll('[data-caso]').forEach((p) => { p.hidden = p.dataset.caso !== caso; });
  // No Instagram do iPhone os três pontinhos ficam no alto, à direita; em outras redes o lugar muda.
  if (ehIOS && /Instagram/i.test(navigator.userAgent)) {
    ['faixa-onde', 'aviso-onde'].forEach((id) => { document.getElementById(id).textContent = 'no canto superior direito do celular'; });
    ['faixa-opcao', 'aviso-opcao'].forEach((id) => { document.getElementById(id).textContent = 'Abrir no navegador externo'; });
  }
  document.getElementById('faixa-chrome').href = linkChrome('/?instalar');
}
document.getElementById('faixa-fechar').addEventListener('click', () => {
  faixaFechada = true;
  mostrarFaixa();
});
document.getElementById('faixa-botao').addEventListener('click', async () => {
  // Sem o pedido do navegador, leva ao passo a passo.
  if (!(await instalarAgora())) document.getElementById('instalar').scrollIntoView();
});
const botaoInstalar = document.getElementById('botao-instalar');
let instalavel = false;
function mostrarInstalacao() {
  const chrome = document.getElementById('abrir-chrome');
  const noAppDeRede = dentroDeApp && (ehIOS || ehAndroid);
  acao.hidden = instalado() || !(noAppDeRede || ehAndroid || instalavel);
  botaoInstalar.hidden = noAppDeRede;
  chrome.hidden = !(noAppDeRede && ehAndroid);
  chrome.href = linkChrome('/?instalar');
  document.getElementById('aviso-navegador').hidden = !(noAppDeRede && ehIOS);
}
window.addEventListener('beforeinstallprompt', () => { instalavel = true; });
function atualizarInstalacao() {
  mostrarInstalacao();
  mostrarFaixa();
}
iniciarInstalacao(atualizarInstalacao);
atualizarInstalacao();
// Quem veio do Instagram pelo botão "Abrir no Chrome" continua do mesmo ponto.
if (new URLSearchParams(location.search).has('instalar')) (acao.hidden ? document.getElementById('instalar') : acao).scrollIntoView({ block: acao.hidden ? 'start' : 'center' });
botaoInstalar.addEventListener('click', async () => {
  if (await instalarAgora()) return;
  // O navegador não ofereceu o pedido: mostra o caminho pelo menu.
  botaoInstalar.textContent = 'Toque em ⋮ e escolha “Adicionar à tela inicial”';
});

// O botão fixo aparece depois da abertura e some onde já há um botão grande de decisão.
const barra = document.getElementById('barra-fixa');
const visiveis = new Set();
const observador = new IntersectionObserver((itens) => {
  itens.forEach((i) => (i.isIntersecting ? visiveis.add(i.target) : visiveis.delete(i.target)));
  barra.hidden = visiveis.size > 0;
});
document.querySelectorAll('.abertura, .gratis, .precos, .final').forEach((n) => observador.observe(n));

document.addEventListener('click', (e) => {
  const alvo = e.target.closest('[data-evento]');
  if (alvo) medir(alvo.dataset.evento, { local: alvo.dataset.local });
});
carregar();
