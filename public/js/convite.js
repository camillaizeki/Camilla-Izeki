// Tela de convite: o aluno se cadastra pelo link do personal (/c/<link>).
import { api, el, campo, montar, mascararWhats, formatarWhats } from './comum.js';
import { DIAS, ORDEM_DIAS, rotuloHora, chaveHorario, resumoHorarios } from './agenda.js';
import { campoAniversario } from './campo-aniversario.js';
import { contarTela } from './uso.js';

const slug = decodeURIComponent(location.pathname.split('/').filter(Boolean)[1] || '');
let personal = null;
let temPausa = false;
let mesesParado = 1;
let enviando = false;
let erro = '';
let propostaOrigem = null; // código da proposta aceita que trouxe o aluno até aqui

// Depois dos dados básicos: os horários de treino (obrigatórios quando o personal tem agenda) e a anamnese em etapas.
// A lista de perguntas e os horários vêm da API.
let roteiro = [];
let agenda = null; // { duracao, livres: [{ dia, hora }], grade: [{ dia, hora }] }
let tipoAluno = null; // 'novo' (escolhe entre os livres) ou 'ja_treina' (marca os horários em que já treina)
// Presencial ou online. O aluno só escolhe quando o personal atende dos dois jeitos; online não tem horário.
let modalidadesPersonal = 'presencial';
let modalidadeAluno = null;
const modalidadeFinal = () => (modalidadesPersonal === 'ambos' ? modalidadeAluno : modalidadesPersonal);
let passos = []; // 'horarios' e/ou o índice de cada bloco da anamnese
const escolhidos = new Set(); // horários escolhidos ("dia-hora")
let etapa = 0; // 0 = dados básicos; 1..n = posição em "passos"
let basicos = null; // { nome, whats, desde, dia, nasc } guardados ao sair da etapa 0
let campoNasc = null; // aniversário (dia e mês), opcional
const respostas = {};
const detalhes = {};
let pularSaude = false;
let consentimentoSaude = false;
const EXCLUSIVAS = ['Nenhuma', 'Está ótimo assim', 'Nada, sou constante'];
const P = () => personal.nome.trim(); // nome como o personal cadastrou (ex.: "Personal Fiona")
const comNome = (t) => t.replaceAll('{personal}', P());
const deChave = (k) => { const [dia, hora] = k.split('-'); return { dia: Number(dia), hora }; };
const MAX_HORARIOS = 7;

function montarPassos() {
  const temHorario = agenda?.grade?.length && modalidadeFinal() !== 'online';
  passos = [...(temHorario ? ['horarios'] : []), ...roteiro.map((_, i) => i)];
}

function foto() {
  if (personal.temFoto) return el('img', { class: 'foto', src: '/api/foto/' + personal.slug, alt: 'Foto de ' + personal.nome });
  return el('div', { class: 'foto vazia', 'aria-hidden': 'true' }, personal.nome.slice(0, 1));
}

// WhatsApp com DDD: 10 ou 11 dígitos (com ou sem o 55 na frente), a mesma regra do servidor.
function whatsValido(valor) {
  const d = String(valor || '').replace(/\D/g, '');
  return d.length === 10 || d.length === 11 || ((d.length === 12 || d.length === 13) && d.startsWith('55'));
}

// Etapa 0: guarda os dados básicos e segue para os horários e a anamnese.
async function continuar(evento) {
  evento.preventDefault();
  if (enviando) return;
  const f = evento.target;
  const nasc = campoNasc.ler();
  basicos = { nome: f.nome.value, whats: f.whats.value, desde: tipoAluno === 'ja_treina' ? f.desde.value : '', dia: f.dia.value, nasc: nasc.valor ?? '' };
  const mostrarErro = (texto) => {
    erro = texto;
    desenhar(basicos);
    document.querySelector('.erro')?.scrollIntoView({ block: 'center' });
  };
  if (!whatsValido(basicos.whats)) return mostrarErro('Confira o WhatsApp, com DDD. Ex.: (62) 900000000');
  if (nasc.erro) return mostrarErro(nasc.erro);
  if (modalidadesPersonal === 'ambos' && !modalidadeAluno) {
    erro = 'Conte se o seu treino é presencial ou online.';
    desenhar(basicos);
    document.querySelector('.erro')?.scrollIntoView({ block: 'center' });
    return;
  }
  if (!tipoAluno) {
    erro = `Conte se você é aluno novo ou se já treina com ${P()}.`;
    desenhar(basicos);
    document.querySelector('.erro')?.scrollIntoView({ block: 'center' });
    return;
  }
  erro = '';
  montarPassos();
  if (!passos.length) return irPara('enviar'); // sem outras etapas: o próprio envio confere tudo
  // Antes da anamnese: confere se o WhatsApp já está cadastrado, para o aluno não descobrir só no fim.
  enviando = true;
  desenhar(basicos);
  try {
    await api('convite/' + slug + '/verificar', 'POST', { whatsapp: basicos.whats });
  } catch (e) {
    enviando = false;
    if (e.status !== 409 && e.status !== 400) { irPara(1); return; } // sem conexão agora: segue; o envio confere de novo
    return mostrarErro(e.message);
  }
  enviando = false;
  irPara(1);
}

// Redesenha a etapa em que o aluno está. Sem horários nem anamnese, o envio sai da própria etapa 0.
function telaAtual() {
  if (etapa === 0) desenhar(basicos);
  else desenharEtapa();
}

async function enviar() {
  if (enviando) return;
  enviando = true;
  erro = '';
  telaAtual();
  try {
    const { token } = await api('convite/' + slug, 'POST', {
      nome: basicos.nome,
      whatsapp: basicos.whats,
      mesInicio: basicos.desde || null,
      mesesPausa: basicos.desde && temPausa ? mesesParado : 0,
      diaVenc: basicos.dia ? Number(basicos.dia) : null,
      nascimento: basicos.nasc || null,
      aceite: true,
      proposta: propostaOrigem || undefined,
      anamnese: roteiro.length ? { respostas, detalhes, pularSaude, consentimentoSaude } : undefined,
      tipo: tipoAluno,
      modalidade: modalidadeFinal(),
      horarios: modalidadeFinal() === 'online' ? [] : [...escolhidos].map(deChave),
    });
    location.href = '/a/' + token + '?novo=1';
  } catch (e) {
    erro = e.message;
    enviando = false;
    // Alguém pegou o horário antes: atualiza os livres e volta para a escolha.
    if (e.status === 409 && e.dados?.codigo && passos.includes('horarios')) {
      try {
        agenda = (await api('convite/' + slug)).agenda || { livres: [] };
      } catch { /* mantém a lista anterior */ }
      const livres = new Set((tipoAluno === 'novo' ? agenda.livres || [] : agenda.grade || []).map(chaveHorario));
      for (const k of [...escolhidos]) if (!livres.has(k)) escolhidos.delete(k);
      etapa = passos.indexOf('horarios') + 1;
      window.scrollTo(0, 0);
    }
    telaAtual();
    document.querySelector('.erro')?.scrollIntoView({ block: 'center' });
  }
}

function irPara(n) {
  if (n === 'enviar') return enviar();
  etapa = n;
  erro = '';
  if (etapa === 0) desenhar(basicos);
  else desenharEtapa();
  window.scrollTo(0, 0);
}

// ---------- Anamnese ----------

const visivel = (q) => !q.mostrarSe || respostas[q.mostrarSe.id] === q.mostrarSe.valor;
const detalheAtivo = (q) => {
  const v = respostas[q.id];
  if (!q.detalhe || v == null || (Array.isArray(v) && !v.length)) return false;
  if (q.detalhe.quando === '*') return true;
  return (Array.isArray(v) ? v : [v]).some((x) => q.detalhe.quando.includes(x));
};

function escolher(q, opcao) {
  if (q.tipo !== 'varios') {
    respostas[q.id] = opcao;
  } else {
    let lista = respostas[q.id] || [];
    if (lista.includes(opcao)) lista = lista.filter((x) => x !== opcao);
    else if (EXCLUSIVAS.includes(opcao)) lista = [opcao];
    else {
      lista = lista.filter((x) => !EXCLUSIVAS.includes(x));
      if (q.max && lista.length >= q.max) lista = [...lista.slice(1)]; // troca a mais antiga
      lista = [...lista, opcao];
    }
    respostas[q.id] = lista;
  }
  desenharEtapa();
}

function pergunta(q) {
  if (!visivel(q)) return null;
  const opcoes = q.tipo === 'simnao' ? ['Sim', 'Não'] : q.opcoes;
  const marcada = (o) => (q.tipo === 'varios' ? (respostas[q.id] || []).includes(o) : respostas[q.id] === o);
  const muitas = opcoes.length > 4 || opcoes.some((o) => o.length > 22);
  let campoDetalhe = null;
  if (detalheAtivo(q)) {
    const id = 'det-' + q.id;
    const atributos = {
      id, name: id, value: detalhes[q.id] ?? '',
      oninput: (e) => { detalhes[q.id] = e.target.value; },
    };
    campoDetalhe = el('div', { class: 'campo' },
      el('label', { for: id }, q.detalhe.rotulo),
      q.detalhe.tipo === 'numero'
        ? el('input', { ...atributos, type: 'number', inputmode: 'numeric', min: String(q.detalhe.min), max: String(q.detalhe.max) })
        : el('textarea', { ...atributos, rows: '3', maxlength: '400', required: !!q.detalhe.obrigatorio })
    );
  }
  return el('div', { class: 'pergunta', role: 'group' },
    el('p', { class: 'pergunta-titulo' }, comNome(q.texto)),
    q.ajuda && el('p', { class: 'pequeno suave' }, q.ajuda),
    el('div', { class: 'opcoes' + (muitas ? ' lista' : '') },
      opcoes.map((o) => el('button', { type: 'button', class: 'opcao', 'aria-pressed': String(marcada(o)), onclick: () => escolher(q, o) }, o))
    ),
    campoDetalhe
  );
}

// Confere a etapa antes de seguir: toda pergunta visível respondida e os campos obrigatórios preenchidos.
function faltando(bloco) {
  if (bloco.saude && pularSaude) return null;
  for (const q of bloco.perguntas) {
    if (!visivel(q)) continue;
    const v = respostas[q.id];
    if (v == null || (Array.isArray(v) && !v.length)) return `Responda: ${comNome(q.texto)}`;
    if (detalheAtivo(q) && q.detalhe.obrigatorio && !String(detalhes[q.id] || '').trim()) return `Preencha: ${q.detalhe.rotulo}`;
  }
  if (bloco.saude && !consentimentoSaude) return 'Marque a autorização para guardar as respostas de saúde, ou toque em "Prefiro não responder".';
  return null;
}

// Escolha dos horários fixos: só os livres aparecem, sem dizer quem está nos outros.
// Horários de treino, obrigatórios. Aluno novo: só os livres. Quem já treina: todos os horários de atendimento,
// para marcar os que já são dele. Ninguém vê quem ocupa os horários.
function desenharHorarios() {
  const total = passos.length + 1;
  const ultima = etapa === passos.length;
  const jaTreina = tipoAluno === 'ja_treina';
  const opcoes = (jaTreina ? agenda.grade : agenda.livres) || [];
  const dias = ORDEM_DIAS.filter((d) => opcoes.some((h) => h.dia === d));
  const semVaga = !jaTreina && !opcoes.length;
  const seguir = () => {
    if (!semVaga && !escolhidos.size) {
      erro = jaTreina ? 'Marque pelo menos um horário em que você treina.' : 'Escolha pelo menos um horário de treino.';
      return desenharHorarios();
    }
    irPara(ultima ? 'enviar' : etapa + 1);
  };
  const tocar = (k) => {
    erro = '';
    if (escolhidos.has(k)) escolhidos.delete(k);
    else if (escolhidos.size >= MAX_HORARIOS) erro = `No máximo ${MAX_HORARIOS} horários.`;
    else escolhidos.add(k);
    const rolagem = window.scrollY;
    desenharHorarios();
    window.scrollTo(0, rolagem);
  };
  const escolha = [...escolhidos].map(deChave);
  montar(
    el('div', { class: 'coluna', style: 'gap: 8px' },
      el('p', { class: 'pequeno suave' }, `Etapa ${etapa + 1} de ${total}`),
      el('div', { class: 'progresso', role: 'progressbar', 'aria-valuemin': '1', 'aria-valuemax': String(total), 'aria-valuenow': String(etapa + 1) },
        el('div', { style: `width: ${Math.round(((etapa + 1) / total) * 100)}%` })),
      el('h1', { style: 'font-size: 28px' }, jaTreina ? 'Seus horários de treino' : 'Escolha seu horário'),
      el('p', { class: 'suave' }, jaTreina
        ? `Marque os horários em que você treina com ${P()} toda semana.`
        : `Estes são os horários livres na agenda de ${P()}. Escolha em quais você quer treinar toda semana.`),
      el('p', { class: 'pequeno suave' }, jaTreina
        ? 'Se treina mais de uma vez por semana, marque todos.'
        : `Cada aula tem ${agenda.duracao} min. O horário fica reservado para você até ${P()} confirmar.`)
    ),
    el('div', { class: 'coluna', style: 'gap: 12px' },
      semVaga && el('p', { class: 'aviso' }, `A agenda de ${P()} está cheia no momento. Continue o cadastro: ${P()} vai falar com você sobre o horário.`),
      dias.map((d) => el('div', { class: 'pergunta', role: 'group', 'aria-label': DIAS[d] },
        el('p', { class: 'pergunta-titulo' }, DIAS[d]),
        el('div', { class: 'horas' }, opcoes.filter((h) => h.dia === d).map((h) => {
          const k = chaveHorario(h);
          return el('button', { type: 'button', class: 'hora', 'aria-pressed': String(escolhidos.has(k)), 'aria-label': `${DIAS[d]} ${rotuloHora(h.hora)}`, onclick: () => tocar(k) },
            el('span', {}, rotuloHora(h.hora)));
        }))
      ))
    ),
    escolha.length > 0 && el('p', { class: 'aviso' }, (jaTreina ? 'Você treina: ' : 'Você escolheu: ') + resumoHorarios(escolha)),
    erro && el('p', { class: 'erro', role: 'alert' }, erro),
    el('div', { class: 'coluna fim' },
      el('button', { class: 'botao', type: 'button', disabled: enviando, onclick: seguir }, enviando ? 'Enviando…' : ultima ? 'Começar minha jornada' : 'Continuar'),
      el('button', { class: 'link', type: 'button', disabled: enviando, onclick: () => irPara(etapa - 1) }, 'Voltar'),
      ultima && el('p', { class: 'pequeno suave centro' },
        `Ao continuar, você concorda em compartilhar esses dados com ${P()}. `,
        el('a', { href: '/privacidade' }, 'Privacidade'))
    )
  );
}

function desenharEtapa() {
  const passo = passos[etapa - 1];
  if (passo === 'horarios') return desenharHorarios();
  const bloco = roteiro[passo];
  const total = passos.length + 1;
  const ultima = etapa === passos.length;
  const seguir = () => {
    const falta = faltando(bloco);
    if (falta) {
      erro = falta;
      desenharEtapa();
      return;
    }
    irPara(ultima ? 'enviar' : etapa + 1);
  };
  montar(
    el('div', { class: 'coluna', style: 'gap: 8px' },
      el('p', { class: 'pequeno suave' }, `Etapa ${etapa + 1} de ${total}`),
      el('div', { class: 'progresso', role: 'progressbar', 'aria-valuemin': '1', 'aria-valuemax': String(total), 'aria-valuenow': String(etapa + 1) },
        el('div', { style: `width: ${Math.round(((etapa + 1) / total) * 100)}%` })),
      el('h1', { style: 'font-size: 28px' }, bloco.etapa),
      el('p', { class: 'suave' }, bloco.saude
        ? `Essas respostas ajudam ${P()} a montar um treino seguro para você. Só ${P()} vê.`
        : passo === 0 ? `Responda em poucos toques para ${P()} conhecer você melhor.` : 'Toque nas opções que combinam com você.')
    ),
    el('div', { class: 'coluna', style: 'gap: 12px' },
      bloco.perguntas.map(pergunta),
      bloco.saude && el('label', { class: 'marca' },
        el('input', { type: 'checkbox', checked: consentimentoSaude, onchange: (e) => { consentimentoSaude = e.target.checked; pularSaude = false; } }),
        el('span', { class: 'pequeno' }, `Autorizo ${P()} a usar essas informações de saúde para adaptar meus treinos.`)
      )
    ),
    erro && el('p', { class: 'erro', role: 'alert' }, erro),
    el('div', { class: 'coluna fim' },
      el('button', { class: 'botao', type: 'button', disabled: enviando, onclick: seguir }, enviando ? 'Enviando…' : ultima ? 'Começar minha jornada' : 'Continuar'),
      bloco.saude && el('button', {
        class: 'link', type: 'button',
        onclick: () => {
          pularSaude = true;
          consentimentoSaude = false;
          irPara(ultima ? 'enviar' : etapa + 1);
        },
      }, 'Prefiro não responder sobre saúde agora'),
      el('button', { class: 'link', type: 'button', disabled: enviando, onclick: () => irPara(etapa - 1) }, 'Voltar'),
      ultima && el('p', { class: 'pequeno suave centro' },
        `Ao continuar, você concorda em compartilhar esses dados com ${P()}. `,
        el('a', { href: '/privacidade' }, 'Privacidade'))
    )
  );
}

function desenhar(anterior) {
  const valores = anterior || { nome: '', whats: '', desde: '', dia: '', nasc: '' };
  campoNasc = campoAniversario('c', valores.nasc || null, {
    rotulo: 'Seu aniversário (opcional)',
    dica: `Para ${personal.nome} lembrar do seu dia. Não pedimos o ano.`,
  });

  // Pergunta de pausa: só aparece depois que a pessoa diz desde quando treina,
  // porque serve apenas para descontar da contagem os meses sem treino.
  const rotuloMeses = el('strong', { 'aria-live': 'polite' });
  const menos = el('button', { type: 'button', class: 'icone-botao', 'aria-label': 'Menos um mês' }, '−');
  const mais = el('button', { type: 'button', class: 'icone-botao', 'aria-label': 'Mais um mês' }, '+');
  const atualizarContador = () => {
    rotuloMeses.textContent = mesesParado === 1 ? '1 mês' : mesesParado + ' meses';
    menos.disabled = mesesParado <= 1;
  };
  menos.addEventListener('click', () => { mesesParado = Math.max(1, mesesParado - 1); atualizarContador(); });
  mais.addEventListener('click', () => { mesesParado = Math.min(240, mesesParado + 1); atualizarContador(); });
  atualizarContador();

  const quanto = el('div', { class: 'campo', hidden: !temPausa },
    el('span', { class: 'rotulo-campo' }, 'Quanto tempo ficou sem treinar, somando tudo?'),
    el('div', { class: 'contador' }, menos, rotuloMeses, mais),
    el('p', { class: 'pequeno suave' }, 'Esses meses não entram na contagem da sua jornada.')
  );
  const escolha = (valor, texto) => el('button', {
    type: 'button', class: 'opcao', 'aria-pressed': String(temPausa === valor),
    onclick: (e) => {
      temPausa = valor;
      e.currentTarget.parentElement.querySelectorAll('.opcao').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
      quanto.hidden = !temPausa;
    },
  }, texto);
  const pausaCampo = el('div', { class: 'pergunta', role: 'group', hidden: !valores.desde },
    el('p', { class: 'pergunta-titulo' }, 'Nesse período, você ficou algum tempo sem treinar com ' + personal.nome + '?'),
    el('div', { class: 'opcoes' }, escolha(false, 'Não, treinei direto'), escolha(true, 'Sim, dei uma pausa')),
    quanto
  );

  // Aluno novo ou que já treina: muda quais horários aparecem e se faz sentido perguntar desde quando treina.
  const campoDesde = campo('Desde quando treina com ' + personal.nome + '? (opcional)', {
    id: 'desde', name: 'desde', type: 'month', value: valores.desde,
    oninput: (e) => { pausaCampo.hidden = !e.target.value; },
    onchange: (e) => { pausaCampo.hidden = !e.target.value; },
  }, 'input', 'Mês e ano em que começou. Conta para os seus selos.');
  const mostrarJaTreina = () => {
    campoDesde.hidden = tipoAluno !== 'ja_treina';
    pausaCampo.hidden = tipoAluno !== 'ja_treina' || !document.getElementById('desde')?.value;
  };
  const tipo = (valor, texto) => el('button', {
    type: 'button', class: 'opcao', 'aria-pressed': String(tipoAluno === valor),
    onclick: (e) => {
      if (tipoAluno !== valor) escolhidos.clear(); // os horários dependem do tipo
      tipoAluno = valor;
      document.querySelector('form .erro')?.remove();
      e.currentTarget.parentElement.querySelectorAll('.opcao').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
      mostrarJaTreina();
    },
  }, texto);
  const perguntaTipo = el('div', { class: 'pergunta', role: 'group' },
    el('p', { class: 'pergunta-titulo' }, `Você já treina com ${personal.nome}?`),
    el('div', { class: 'opcoes' }, tipo('novo', 'Sou aluno novo'), tipo('ja_treina', 'Já treino'))
  );
  campoDesde.hidden = tipoAluno !== 'ja_treina';
  pausaCampo.hidden = tipoAluno !== 'ja_treina' || !valores.desde;
  const perguntaModalidade = modalidadesPersonal === 'ambos' && el('div', { class: 'pergunta', role: 'group' },
    el('p', { class: 'pergunta-titulo' }, `Seu treino com ${personal.nome} é:`),
    el('div', { class: 'opcoes' },
      [['presencial', 'Presencial'], ['online', 'Online']].map(([valor, texto]) => el('button', {
        type: 'button', class: 'opcao', 'aria-pressed': String(modalidadeAluno === valor),
        onclick: (e) => {
          modalidadeAluno = valor;
          if (valor === 'online') escolhidos.clear();
          montarPassos();
          document.querySelector('form .erro')?.remove();
          e.currentTarget.parentElement.querySelectorAll('.opcao').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
          const rotulo = document.getElementById('etapa0');
          if (rotulo) rotulo.textContent = passos.length ? `Etapa 1 de ${passos.length + 1}` : '';
        },
      }, texto))
    )
  );

  queueMicrotask(() => {
    const campoWhats = document.getElementById('whats');
    if (campoWhats) mascararWhats(campoWhats);
  });
  montar(
    el('div', { class: 'coluna', style: 'align-items: flex-start' },
      foto(),
      el('h1', { style: 'font-size: 32px' }, personal.nome + ' te convidou'),
      el('p', { class: 'suave' }, 'Acompanhe sua jornada de treino e desbloqueie cada mês em um toque.')
    ),
    el('p', { class: 'pequeno suave', id: 'etapa0' }, passos.length ? `Etapa 1 de ${passos.length + 1}` : ''),
    el('form', { class: 'coluna cresce', style: 'gap: 14px', onsubmit: continuar },
      campo('Seu nome', { id: 'nome', name: 'nome', type: 'text', required: true, autocomplete: 'name', value: valores.nome }),
      campo('Seu WhatsApp', { id: 'whats', name: 'whats', type: 'tel', required: true, autocomplete: 'tel', placeholder: '(62) 900000000', value: valores.whats }),
      campoNasc.no,
      perguntaModalidade,
      perguntaTipo,
      campoDesde,
      pausaCampo,
      el('div', { class: 'campo' },
        el('label', { for: 'dia' }, 'Dia do vencimento (opcional)'),
        el('select', { id: 'dia', name: 'dia' },
          el('option', { value: '', selected: !valores.dia, disabled: true, hidden: true }, 'Escolha o dia'),
          Array.from({ length: 31 }, (_, i) => el('option', { value: String(i + 1), selected: valores.dia === String(i + 1) }, 'Todo dia ' + (i + 1)))
        ),
        el('p', { class: 'pequeno suave' }, 'O dia do mês em que você costuma pagar. ' + personal.nome + ' pode ajustar depois.')
      ),
      erro && el('p', { class: 'erro', role: 'alert' }, erro),
      el('div', { class: 'coluna fim' },
        el('button', { class: 'botao', type: 'submit', disabled: enviando }, enviando ? (passos.length ? 'Conferindo…' : 'Enviando…') : passos.length ? 'Continuar' : 'Começar minha jornada'),
        !passos.length && el('p', { class: 'pequeno suave centro' },
          'Ao continuar, você concorda em compartilhar esses dados com ' + personal.nome + '. ',
          el('a', { href: '/privacidade' }, 'Privacidade')
        )
      )
    )
  );
}

try {
  const dadosConvite = await api('convite/' + slug);
  contarTela('aluno:convite');
  personal = dadosConvite.personal;
  // O personal ainda está montando a agenda: o cadastro espera, para ninguém entrar sem horário.
  if (dadosConvite.configurando) {
    montar(
      el('div', { class: 'coluna', style: 'align-items: flex-start' },
        foto(),
        el('h1', { style: 'font-size: 30px' }, 'Quase lá'),
        el('p', { class: 'suave' }, `${P()} está terminando de configurar a agenda. Tente de novo em breve por este mesmo link.`)
      )
    );
    throw null;
  }
  roteiro = dadosConvite.anamnese || [];
  agenda = dadosConvite.agenda || null;
  modalidadesPersonal = dadosConvite.modalidades || 'presencial';
  montarPassos();
  document.title = 'Convite de ' + personal.nome + ' | Renova.AI';
  // Vindo de uma proposta aceita: nome, WhatsApp, modalidade e dia já preenchidos, e o aluno é novo.
  const q = new URLSearchParams(location.search);
  if (q.get('proposta')) {
    propostaOrigem = q.get('proposta');
    tipoAluno = 'novo';
    if (modalidadesPersonal === 'ambos' && ['presencial', 'online'].includes(q.get('mod'))) modalidadeAluno = q.get('mod');
    montarPassos();
    const dia = Number(q.get('dia'));
    desenhar({ nome: q.get('nome') || '', whats: q.get('whats') ? formatarWhats(q.get('whats')) : '', desde: '', dia: dia >= 1 && dia <= 31 ? String(dia) : '' });
  } else desenhar();
} catch (e) {
  if (e) {
    montar(
      el('h1', {}, e.status === 404 ? 'Convite não encontrado' : 'Não deu para abrir o convite'),
      el('p', { class: 'suave' }, e.message),
      e.status !== 404 && el('button', { class: 'botao', onclick: () => location.reload() }, 'Tentar de novo')
    );
  }
}
