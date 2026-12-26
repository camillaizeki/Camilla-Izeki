// Funções usadas por todas as telas.

// Sinal de "processando": enquanto uma gravação (POST, PUT, DELETE) e a recarga que vem logo depois estão em
// andamento, uma barra corre no topo da tela e o botão tocado mostra que está trabalhando e não aceita outro toque.
// Leituras fora de uma gravação (ex.: conferência do Pix a cada poucos segundos) não mostram nada.
let pendentes = 0;
let acaoAtiva = false;
let ultimoToque = { botao: null, em: 0 };
let botaoOcupado = null;
let fimDaAcao = null;
if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('button, a.botao');
    if (b) ultimoToque = { botao: b, em: Date.now() };
  }, true);
  document.addEventListener('submit', (e) => {
    ultimoToque = { botao: e.submitter || e.target.querySelector('[type="submit"]'), em: Date.now() };
  }, true);
}

function comecarProcesso(metodo) {
  if (typeof document === 'undefined') return false;
  if (metodo === 'GET' && !acaoAtiva) return false;
  pendentes += 1;
  clearTimeout(fimDaAcao);
  if (!acaoAtiva) {
    acaoAtiva = true;
    document.body.classList.add('processando');
    const b = ultimoToque.botao;
    if (b && b.isConnected && Date.now() - ultimoToque.em < 2000) {
      botaoOcupado = { no: b, desligado: b.disabled };
      b.classList.add('carregando');
      b.setAttribute('aria-busy', 'true');
      if ('disabled' in b) b.disabled = true;
    }
  }
  return true;
}

function terminarProcesso() {
  pendentes = Math.max(0, pendentes - 1);
  if (pendentes) return;
  // Espera um instante: a recarga que vem depois da gravação ainda faz parte da mesma ação.
  fimDaAcao = setTimeout(() => {
    if (pendentes) return;
    acaoAtiva = false;
    document.body.classList.remove('processando');
    if (botaoOcupado?.no.isConnected) {
      botaoOcupado.no.classList.remove('carregando');
      botaoOcupado.no.removeAttribute('aria-busy');
      if ('disabled' in botaoOcupado.no) botaoOcupado.no.disabled = botaoOcupado.desligado;
    }
    botaoOcupado = null;
  }, 250);
}

// Aviso que aparece por cima, no pé da tela, para um erro que a pessoa não estaria vendo onde está.
export function avisoFlutuante(texto) {
  document.getElementById('aviso-flutuante')?.remove();
  if (!texto) return;
  const fechar = () => caixa.remove();
  const caixa = el('div', { id: 'aviso-flutuante', class: 'aviso-flutuante', role: 'alert' },
    el('span', {}, texto),
    el('button', { type: 'button', class: 'aviso-flutuante-fechar', 'aria-label': 'Fechar aviso', onclick: fechar }, '×')
  );
  document.body.append(caixa);
  setTimeout(() => { if (caixa.isConnected) caixa.classList.add('saindo'); setTimeout(fechar, 300); }, 7000);
}

export async function api(caminho, metodo = 'GET', dados) {
  const contou = comecarProcesso(metodo);
  try {
    return await chamarApi(caminho, metodo, dados);
  } finally {
    if (contou) terminarProcesso();
  }
}

async function chamarApi(caminho, metodo, dados) {
  let resposta;
  try {
    resposta = await fetch('/api/' + caminho, {
      method: metodo,
      headers: dados ? { 'content-type': 'application/json' } : undefined,
      body: dados ? JSON.stringify(dados) : undefined,
      credentials: 'same-origin',
    });
  } catch {
    throw new Error('Sem conexão. Confira a internet e tente de novo.');
  }
  let corpo = {};
  try {
    corpo = await resposta.json();
  } catch {
    /* resposta sem corpo */
  }
  if (!resposta.ok) {
    const erro = new Error(corpo.erro || 'Algo deu errado. Tente de novo.');
    erro.status = resposta.status;
    erro.dados = corpo;
    throw erro;
  }
  return corpo;
}

// Cria elementos sem montar HTML com texto do usuário.
export function el(tag, atributos = {}, ...filhos) {
  const no = document.createElement(tag);
  for (const [chave, valor] of Object.entries(atributos || {})) {
    if (valor == null || valor === false) continue;
    if (chave === 'class') no.className = valor;
    else if (chave.startsWith('on')) no.addEventListener(chave.slice(2), valor);
    else if (chave === 'value') no.value = valor;
    else if (chave === 'checked') no.checked = !!valor;
    else no.setAttribute(chave, valor === true ? '' : valor);
  }
  for (const filho of filhos.flat(3)) {
    if (filho == null || filho === false) continue;
    no.append(filho.nodeType ? filho : String(filho));
  }
  return no;
}

const DESENHOS = {
  check: '<path d="M5 12l5 5 9-10"/>',
  relogio: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  cadeado: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  compartilhar: '<path d="M12 15V3"/><path d="M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
  raio: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  pausa: '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>',
  trocar: '<path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 21v-5h5"/>',
  olho: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  olhoFechado: '<path d="M10.6 5.1A10.6 10.6 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.5 6.6A16.600 16.600 0 0 0 2 12s3.600 7 10 7a9.800 9.800 0 0 0 5.400-1.600"/><path d="M9.900 9.900a3 3 0 0 0 4.200 4.200"/><path d="M3 3l18 18"/>',
  comprovante: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
};

export function icone(nome, { tamanho = 22, cor = 'currentColor', traco = 2 } = {}) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', tamanho);
  svg.setAttribute('height', tamanho);
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', cor);
  svg.setAttribute('stroke-width', traco);
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = DESENHOS[nome] || '';
  return svg;
}

export const meses = (n) => (n === 1 ? '1 mês' : n + ' meses');

export const reais = (centavos) =>
  (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// "250", "250,5" ou "R$ 250,00" viram centavos.
export function paraCentavos(texto) {
  const limpo = String(texto || '').replace(/[^\d,.]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  const valor = Math.round(parseFloat(limpo) * 100);
  return Number.isFinite(valor) ? valor : 0;
}

// "dica" é uma frase curta abaixo do campo, usada só onde o rótulo não basta.
export function campo(rotulo, atributos, tag = 'input', dica = '') {
  const id = atributos.id;
  return el('div', { class: 'campo' }, el('label', { for: id }, rotulo), el(tag, atributos), dica && el('p', { class: 'pequeno suave' }, dica));
}

export async function copiar(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    const area = el('textarea', { value: texto, style: 'position:fixed;opacity:0' });
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }
}

export function montar(...filhos) {
  const app = document.getElementById('app');
  app.replaceChildren(...filhos.flat(3).filter(Boolean));
}

// Máscara de celular no formato (62) 900000000, aplicada enquanto a pessoa digita.
export function formatarWhats(valor) {
  const d = String(valor || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '').slice(0, 11);
  return d.length > 2 ? `(${d.slice(0, 2)}) ${d.slice(2)}` : d;
}

export function mascararWhats(input) {
  input.addEventListener('input', () => {
    input.value = formatarWhats(input.value);
  });
  return input;
}
