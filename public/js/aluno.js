// Página do aluno (/a/<código>): trilha, renovação por Pix e arte para compartilhar.
import { api, el, icone, meses, reais, copiar, montar } from './comum.js';
import { DIAS, ORDEM_DIAS, rotuloHora, chaveHorario, resumoHorarios } from './agenda.js';

const token = location.pathname.split('/').filter(Boolean)[1] || '';
let d = null; // dados vindos do servidor
const busca = new URLSearchParams(location.search);
let tela = busca.get('novo') ? 'desbloqueio' : busca.has('horarios') ? 'horarios' : 'trilha';
const escolhidos = new Set(); // horários marcados na tela "Meus horários" ("dia-hora")
let salvando = false;
let fraseIdx = 0;
let aviso = '';
let fotoImg = null;

const P = () => d.personal.nome;

async function carregar() {
  d = await api('aluno/' + token);
  if (!d.frases.length) d.frases = ['Mais um mês de treino concluído.'];
}

function selo(numero, tamanho, borda = '#FFFFFF') {
  const id = 'ouro' + Math.random().toString(36).slice(2, 8);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', tamanho);
  svg.setAttribute('height', tamanho);
  svg.setAttribute('viewBox', '0 0 96 96');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Selo de ' + meses(numero));
  svg.innerHTML =
    `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFC56E"/><stop offset="1" stop-color="#FFA53D"/></linearGradient></defs>` +
    `<polygon points="48,4 88,26 88,70 48,92 8,70 8,26" fill="url(#${id})" stroke="${borda}" stroke-width="3" stroke-linejoin="round"/>` +
    `<text x="48" y="60" text-anchor="middle" font-family="Space Grotesk, sans-serif" font-weight="700" font-size="${numero > 99 ? 26 : 36}" fill="#0F2A27">${Number(numero)}</text>`;
  return svg;
}

// ---------- Telas ----------

function telaDesbloqueio() {
  const s = d.selo;
  return el('div', { class: 'tela-escura' },
    selo(d.meses, 148),
    s.nome && el('p', { class: 'rotulo' }, 'Selo ' + s.nome + ' desbloqueado'),
    el('h1', { style: 'font-size: 32px' }, d.meses > 0 ? `${d.nome}, você já tem ${meses(d.meses)} de treino` : `${d.nome}, sua jornada com ${P()} começa agora`),
    el('p', { style: 'color: #C6DBD6' }, `${s.proximo.faltam === 1 ? 'Falta 1 mês' : 'Faltam ' + s.proximo.faltam + ' meses'} para o selo ${s.proximo.nome}.`),
    el('button', { class: 'botao lima', style: 'margin-top: 12px', onclick: () => ir('trilha') }, 'Ver minha trilha')
  );
}

function fase(f) {
  const icones = { feita: ['check', 3], pendente: ['relogio', 2], travada: ['cadeado', 2] };
  const [nome, traco] = icones[f.estado];
  return el('div', { class: 'fase ' + f.estado },
    el('div', { class: 'no' }, icone(nome, { tamanho: 24, traco, cor: f.estado === 'travada' ? '#6B7D78' : f.estado === 'pendente' ? '#00796A' : '#0F2A27' })),
    el('div', {},
      el('h3', {}, 'Mês ' + f.n + (f.mes ? ' · ' + f.mes : '')),
      el('p', { class: 'pequeno suave' }, f.nota)
    )
  );
}

const aulasTxt = (n) => (n === 1 ? '1 aula' : `${n} aulas`);

// Aluno de pacote: mostra o saldo de aulas e o botão de renovar.
function acaoDoPacote() {
  const saldo = d.saldo;
  const texto = saldo > 0 ? `Restam ${aulasTxt(saldo)} no seu pacote.` : saldo === 0 ? 'As aulas do seu pacote acabaram.' : `Você já fez ${aulasTxt(-saldo)} além do pacote.`;
  return [
    el('div', { class: 'cartao' },
      el('p', { class: 'suave' }, `Pacote de ${aulasTxt(d.pacoteAulas)}`),
      el('p', { style: "font-family: 'Space Grotesk', sans-serif; font-weight: 700; font-size: 20px" }, texto)
    ),
    d.pacoteInformado
      ? el('p', { class: 'pequeno suave centro' }, `${P()} vai confirmar o pagamento e as aulas novas entram no seu saldo.`)
      : d.pix
        ? el('button', { class: saldo <= 2 ? 'botao' : 'botao claro', onclick: () => ir('pix') }, 'Renovar pacote')
        : el('p', { class: 'aviso' }, `${P()} ainda está terminando de configurar a renovação. Volte em breve.`),
  ];
}

function acaoDaTrilha() {
  if (d.status === 'novo') {
    return el('p', { class: 'aviso' }, `Cadastro enviado. Assim que ${P()} confirmar, você poderá acompanhar tudo por aqui.`);
  }
  if (d.modo === 'pacote') return acaoDoPacote();
  if (d.situacao === 'informado') {
    return [
      el('p', { class: 'pequeno suave centro' }, `Pagamento avisado! Assim que ${P()} confirmar o recebimento, ${d.nomeAlvo} será desbloqueado na sua trilha.`),
      el('button', { class: 'botao lima', onclick: () => ir('arte') }, 'Compartilhar conquista'),
    ];
  }
  if (!d.pix) {
    return el('p', { class: 'aviso' }, `${P()} ainda está terminando de configurar a renovação. Volte em breve.`);
  }
  const rotulo = d.status === 'pausado' ? 'Voltar e desbloquear ' + d.nomeAlvo : 'Desbloquear ' + d.nomeAlvo;
  return el('button', { class: 'botao', onclick: () => ir('pix') }, rotulo);
}

// Horários fixos: quem ainda não tem informa em quais treina, entre os livres. Depois disso, a troca é com o personal.
function cartaoHorarios() {
  if (d.horarios?.length) {
    return el('p', { class: 'pequeno suave linha', style: 'gap: 6px' }, icone('relogio', { tamanho: 16 }), 'Seus horários: ' + resumoHorarios(d.horarios));
  }
  if (!d.agenda?.livres.length) return null;
  return el('div', { class: 'cartao', style: 'gap: 10px' },
    el('h3', {}, 'Em quais horários você treina?'),
    el('p', { class: 'pequeno suave' }, `Marque seus horários fixos para ${P()} organizar a agenda. Leva 10 segundos.`),
    el('button', { class: 'botao menor', onclick: () => ir('horarios') }, icone('relogio', { tamanho: 18 }), 'Informar meus horários')
  );
}

function telaHorarios() {
  const livres = d.agenda?.livres || [];
  const dias = ORDEM_DIAS.filter((dia) => livres.some((h) => h.dia === dia));
  const escolha = [...escolhidos].map((k) => { const [dia, hora] = k.split('-'); return { dia: Number(dia), hora }; });
  const tocar = (k) => {
    aviso = '';
    if (escolhidos.has(k)) escolhidos.delete(k);
    else if (escolhidos.size >= 7) aviso = 'Escolha no máximo 7 horários.';
    else escolhidos.add(k);
    redesenhar();
  };
  const salvar = async () => {
    if (!escolhidos.size) { aviso = 'Toque em pelo menos um horário.'; return redesenhar(); }
    salvando = true;
    aviso = '';
    redesenhar();
    try {
      await api(`aluno/${token}/horarios`, 'POST', { horarios: escolha });
      await carregar();
      salvando = false;
      ir('trilha');
    } catch (e) {
      salvando = false;
      aviso = e.message;
      // Alguém pegou um horário antes: atualiza a lista e tira o que não está mais livre.
      try {
        await carregar();
        const ainda = new Set((d.agenda?.livres || []).map(chaveHorario));
        for (const k of [...escolhidos]) if (!ainda.has(k)) escolhidos.delete(k);
      } catch { /* mantém a lista */ }
      if (d.horarios?.length) return ir('trilha');
      redesenhar();
    }
  };
  return [
    el('div', { class: 'coluna', style: 'gap: 8px' },
      el('h1', { style: 'font-size: 26px' }, 'Seus horários de treino'),
      el('p', { class: 'suave' }, `Marque os horários em que você treina com ${P()} toda semana.`),
      el('p', { class: 'pequeno suave' }, 'Aparecem só os horários que ainda estão vagos na agenda. Se o seu não aparece, fale com ' + P() + '.')
    ),
    !livres.length && el('p', { class: 'aviso' }, `A agenda está cheia no momento. Combine seu horário com ${P()}.`),
    dias.map((dia) => el('div', { class: 'pergunta', role: 'group', 'aria-label': DIAS[dia] },
      el('p', { class: 'pergunta-titulo' }, DIAS[dia]),
      el('div', { class: 'horas' }, livres.filter((h) => h.dia === dia).map((h) => {
        const k = chaveHorario(h);
        return el('button', { type: 'button', class: 'hora', 'aria-pressed': String(escolhidos.has(k)), 'aria-label': `${DIAS[dia]} ${rotuloHora(h.hora)}`, onclick: () => tocar(k) },
          el('span', {}, rotuloHora(h.hora)));
      }))
    )),
    escolha.length > 0 && el('p', { class: 'aviso' }, 'Você marcou: ' + resumoHorarios(escolha)),
    aviso && el('p', { class: 'erro', role: 'alert' }, aviso),
    el('div', { class: 'coluna fim' },
      livres.length > 0 && el('button', { class: 'botao', disabled: salvando, onclick: salvar }, salvando ? 'Salvando…' : 'Salvar meus horários'),
      el('button', { class: 'link', onclick: () => ir('trilha') }, 'Agora não')
    ),
  ];
}

function redesenhar() {
  const rolagem = window.scrollY;
  montar(telaHorarios());
  window.scrollTo(0, rolagem);
}

function telaTrilha() {
  return [
    el('div', {},
      el('p', { class: 'suave' }, 'Oi, ' + d.nome),
      el('h1', { style: 'font-size: 26px' }, d.meses > 0 ? `${meses(d.meses)} treinando com ${P()}` : `Sua jornada com ${P()}`)
    ),
    d.sequencia >= 2 && el('div', { class: 'sequencia' }, icone('raio', { tamanho: 14, cor: '#0F2A27', traco: 2.5 }), `Sequência: ${d.sequencia} meses seguidos`),
    d.status === 'pausado' && el('p', { class: 'pequeno suave' }, 'Sua jornada está guardada. É só voltar quando quiser.'),
    cartaoHorarios(),
    el('div', { class: 'trilha cresce' }, d.fases.map(fase)),
    el('div', { class: 'coluna fim' },
      acaoDaTrilha(),
      d.status !== 'novo' && d.situacao !== 'informado' && d.meses > 0 &&
        el('button', { class: 'botao claro', onclick: () => ir('arte') }, icone('compartilhar', { tamanho: 18 }), 'Compartilhar minha conquista')
    ),
  ];
}

function telaPix() {
  const copiarBotao = el('button', {
    class: 'botao claro',
    onclick: async () => {
      copiarBotao.textContent = (await copiar(d.pix)) ? 'Código copiado' : 'Selecione e copie o código acima';
    },
  }, 'Copiar código Pix');

  const paguei = el('button', {
    class: 'botao',
    onclick: async () => {
      paguei.disabled = true;
      try {
        await api('aluno/' + token + '/paguei', 'POST', {});
        await carregar();
        fraseIdx = Math.floor(Math.random() * d.frases.length);
        ir('arte');
      } catch (e) {
        aviso = e.message;
        ir('pix');
      }
    },
  }, 'Já paguei');

  return [
    el('button', { class: 'link', style: 'align-self: flex-start', onclick: () => ir('trilha') }, 'Voltar para a trilha'),
    el('div', {},
      el('h1', { style: 'font-size: 30px' }, d.modo === 'pacote' ? 'Renovar pacote' : 'Desbloquear ' + d.nomeAlvo),
      el('p', { class: 'suave', style: 'margin-top: 8px' }, d.modo === 'pacote' ? `Mais ${aulasTxt(d.pacoteAulas)} com ${P()}.` : `Mais um mês com ${P()} na sua trilha.`)
    ),
    el('div', { class: 'cartao', style: 'border: 1.5px solid #01C09E' },
      el('div', { class: 'linha entre' }, el('span', { class: 'suave' }, d.modo === 'pacote' ? 'Pacote' : 'Mensalidade'), el('strong', { style: "font-family: 'Space Grotesk', sans-serif; font-size: 18px" }, reais(d.valor))),
      el('p', { class: 'pequeno suave' }, 'Abra o app do seu banco, escolha Pix copia e cola e cole o código:'),
      el('div', { class: 'pix-codigo' }, d.pix),
      copiarBotao
    ),
    aviso && el('p', { class: 'erro', role: 'alert' }, aviso),
    el('div', { class: 'coluna fim' },
      paguei,
      el('p', { class: 'pequeno suave centro' }, d.modo === 'pacote'
        ? `${P()} confirma o recebimento e as aulas entram no seu saldo.`
        : `${P()} confirma o recebimento e o mês fica desbloqueado na sua trilha.`)
    ),
  ];
}

// ---------- Arte ----------

function mesesNaArte() {
  return d.situacao === 'informado' && d.modo !== 'pacote' ? d.meses + 1 : d.meses;
}

function fraseAtual() {
  return d.frases[fraseIdx % d.frases.length].replaceAll('{meses}', String(mesesNaArte()));
}

function quebrar(ctx, texto, largura) {
  const linhas = [];
  let atual = '';
  for (const palavra of texto.split(/\s+/)) {
    const teste = atual ? atual + ' ' + palavra : palavra;
    if (ctx.measureText(teste).width > largura && atual) {
      linhas.push(atual);
      atual = palavra;
    } else atual = teste;
  }
  if (atual) linhas.push(atual);
  return linhas;
}

async function carregarFoto() {
  if (!d.personal.temFoto || fotoImg) return;
  fotoImg = await new Promise((ok) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => ok(null);
    img.src = '/api/foto/' + d.personal.slug;
  });
}

async function desenharArte(canvas) {
  const L = 1080, A = 1920, topo = 1000;
  canvas.width = L;
  canvas.height = A;
  const ctx = canvas.getContext('2d');
  try {
    await Promise.all([document.fonts.load('700 84px "Space Grotesk"'), document.fonts.load('600 44px Inter')]);
  } catch { /* segue com a fonte do aparelho */ }
  await carregarFoto();

  const fundo = ctx.createLinearGradient(0, 0, 0, A);
  fundo.addColorStop(0, '#0B5A4E');
  fundo.addColorStop(1, '#0E3D37');
  ctx.fillStyle = fundo;
  ctx.fillRect(0, 0, L, A);
  const brilhoFundo = ctx.createRadialGradient(L * 0.9, A * 0.62, 0, L * 0.9, A * 0.62, L * 0.8);
  brilhoFundo.addColorStop(0, 'rgba(1, 192, 158, 0.35)');
  brilhoFundo.addColorStop(1, 'rgba(1, 192, 158, 0)');
  ctx.fillStyle = brilhoFundo;
  ctx.fillRect(0, 0, L, A);
  if (fotoImg) {
    const escala = Math.max(L / fotoImg.width, topo / fotoImg.height);
    const w = fotoImg.width * escala, h = fotoImg.height * escala;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, L, topo);
    ctx.clip();
    ctx.drawImage(fotoImg, (L - w) / 2, (topo - h) / 2, w, h);
    ctx.restore();
  } else {
    ctx.fillStyle = '#13564C';
    ctx.fillRect(0, 0, L, topo);
  }

  // Selo
  const cx = 210, cy = topo, r = 130;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const ang = (Math.PI / 3) * i - Math.PI / 2;
    ctx[i ? 'lineTo' : 'moveTo'](cx + r * Math.cos(ang), cy + r * Math.sin(ang));
  }
  ctx.closePath();
  const ouro = ctx.createLinearGradient(0, cy - r, 0, cy + r);
  ouro.addColorStop(0, '#FFC56E');
  ouro.addColorStop(1, '#FFA53D');
  ctx.fillStyle = ouro;
  ctx.fill();
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#0E3D37';
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.fillStyle = '#0F2A27';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const n = String(mesesNaArte());
  ctx.font = `700 ${n.length > 2 ? 90 : 120}px "Space Grotesk", sans-serif`;
  ctx.fillText(n, cx, cy + 6);

  // Frase
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#FFFFFF';
  let tamanho = 88;
  let linhas;
  do {
    ctx.font = `700 ${tamanho}px "Space Grotesk", sans-serif`;
    linhas = quebrar(ctx, fraseAtual(), L - 160);
    tamanho -= 8;
  } while (linhas.length > 5 && tamanho > 48);
  const alturaLinha = (tamanho + 8) * 1.18;
  linhas.forEach((linha, i) => ctx.fillText(linha, 80, 1270 + i * alturaLinha));

  // Rodapé
  ctx.fillStyle = '#5EE6C8';
  const rodape = (mesesNaArte() > 0 ? `${meses(mesesNaArte())} de treino com ${P()}` : `Treinando com ${P()}`).toUpperCase();
  let corpo = 44;
  do {
    ctx.font = `600 ${corpo}px Inter, sans-serif`;
    corpo -= 2;
  } while (ctx.measureText(rodape).width > L - 160 && corpo > 22);
  ctx.fillText(rodape, 80, 1790);
  ctx.font = '700 34px "Space Grotesk", sans-serif';
  ctx.fillStyle = '#C6DBD6';
  ctx.fillText('Renova', 80, 1850);
  ctx.fillStyle = '#FFA53D';
  ctx.fillText('.AI', 80 + ctx.measureText('Renova').width, 1850);
}

function telaArte() {
  const canvas = el('canvas', { class: 'arte', role: 'img', 'aria-label': 'Imagem da conquista: ' + fraseAtual() });
  desenharArte(canvas);

  const compartilhar = el('button', {
    class: 'botao',
    onclick: async () => {
      const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/png'));
      const arquivo = new File([blob], 'renova-ai.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [arquivo] })) {
        try {
          await navigator.share({ files: [arquivo] });
        } catch { /* a pessoa fechou o compartilhamento */ }
      } else {
        const link = el('a', { href: URL.createObjectURL(blob), download: 'renova-ai.png' });
        link.click();
        compartilhar.textContent = 'Imagem salva. Agora é só postar.';
      }
    },
  }, 'Compartilhar');

  return [
    el('h1', { style: 'font-size: 22px' }, 'Sua conquista para compartilhar'),
    canvas,
    el('div', { class: 'coluna fim', style: 'gap: 10px' },
      d.frases.length > 1 && el('button', {
        class: 'botao claro',
        onclick: () => {
          fraseIdx++;
          canvas.setAttribute('aria-label', 'Imagem da conquista: ' + fraseAtual());
          desenharArte(canvas);
        },
      }, icone('trocar', { tamanho: 18 }), 'Trocar frase'),
      compartilhar,
      el('button', { class: 'link', onclick: () => ir('trilha') }, 'Voltar para a trilha')
    ),
  ];
}

function ir(nova) {
  if (nova !== 'pix') aviso = '';
  if (nova === 'horarios' && !d.agenda) nova = 'trilha'; // já informou, ou o personal não usa a agenda
  tela = nova;
  const telas = { desbloqueio: telaDesbloqueio, trilha: telaTrilha, pix: telaPix, arte: telaArte, horarios: telaHorarios };
  montar(telas[tela]());
  window.scrollTo(0, 0);
}

try {
  await carregar();
  history.replaceState(null, '', location.pathname);
  ir(tela);
} catch (e) {
  montar(el('h1', {}, 'Link não encontrado'), el('p', { class: 'suave' }, e.message));
}
