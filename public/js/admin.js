// Área de administração (/admin): resumo, usuários, pagamentos e configuração da assinatura.
// Entrada com a chave de administração, guardada como segredo ADMIN_KEY na Cloudflare.
import { api, el, campo, copiar, montar, reais, paraCentavos, formatarWhats } from './comum.js';
import { MOMENTOS, textoMensagem } from './mensagens.js';

let entrou = null; // null: ainda verificando
let aba = 'resumo';
let erro = '';
let aviso = '';
let resumo = null;
let usuarios = null;
let pagamentos = null;
let config = null;
let visitas = null;
let diasVisitas = 7;
let backups = null; // cópias de segurança (aba Configuração)
let aberto = null; // id do usuário aberto
let codigo = null; // { nome, email, codigo } recém-gerado
let busca = '';
let filtroUsuarios = 'todos';
let filtroPagamentos = 'todos';
let incluirNaoConcluidos = false;
let tipoMensagem = null; // mensagem escolhida na ficha do usuário (null: a que combina com o momento)

const SITUACAO = {
  teste: ['neutro', 'Em teste'],
  ativa: ['lima', 'Ativa'],
  cortesia: ['lima', 'Cortesia'],
  teste_encerrado: ['forte', 'Teste encerrado'],
  vencida: ['forte', 'Vencida'],
  bloqueada: ['vazio', 'Suspensa'],
};
const STATUS = {
  aprovado: ['lima', 'Aprovado'],
  pendente: ['neutro', 'Pendente'],
  aguardando: ['vazio', 'Não concluído'],
  recusado: ['forte', 'Recusado'],
  cancelado: ['vazio', 'Cancelado'],
  reembolsado: ['forte', 'Devolvido'],
  divergente: ['forte', 'Conferir valor'],
};
const METODO = { pix: 'Pix', cartao: 'Cartão', recorrente: 'Cartão automático', manual: 'Manual' };
const PLANO = { mensal: 'Mensal', trimestral: 'Trimestral', semestral: 'Semestral', anual: 'Anual', teste: 'Teste' };

const chip = ([cor, texto]) => el('span', { class: 'chip ' + cor }, texto);
const dataBR = (iso) => (iso ? new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '—');
const dataHoraBR = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }) : '—');
const paraCampo = (centavos) => (centavos / 100).toFixed(2).replace('.', ',');
const dataCampo = (iso) => (iso ? new Date(new Date(iso).getTime() - 3 * 3600 * 1000).toISOString().slice(0, 10) : '');

function chaveForte() {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  return [...crypto.getRandomValues(new Uint8Array(32))].map((b) => letras[b % letras.length]).join('');
}

function botaoCopiar(texto, rotulo) {
  const botao = el('button', {
    class: 'botao claro menor', type: 'button',
    onclick: async () => { botao.textContent = (await copiar(typeof texto === 'function' ? texto() : texto)) ? 'Copiado' : 'Selecione e copie o texto acima'; },
  }, rotulo);
  return botao;
}

async function carregarAba(nome = aba) {
  if (nome === 'resumo') resumo = await api('admin/resumo');
  if (nome === 'usuarios') usuarios = (await api('admin/usuarios')).usuarios;
  if (nome === 'pagamentos' || (nome === 'usuarios' && aberto)) pagamentos = (await api('admin/pagamentos' + (incluirNaoConcluidos ? '?todos=1' : ''))).pagamentos;
  if (nome === 'visitas') {
    const v = await api('admin/visitas?dias=' + diasVisitas);
    if (v.dias === diasVisitas) visitas = v; // a pessoa pode ter trocado o período enquanto carregava
  }
  if (nome === 'config') [config, backups] = await Promise.all([api('admin/config'), api('admin/backups')]);
}

// Executa uma ação, recarrega a aba e mostra erro ou aviso.
async function agir(funcao, mensagem = '') {
  erro = '';
  aviso = '';
  try {
    await funcao();
    await carregarAba();
    aviso = mensagem;
  } catch (e) {
    if (e.status === 401) entrou = false;
    erro = e.message;
  }
  desenhar();
}

async function trocarAba(nome) {
  aba = nome;
  aberto = null;
  codigo = null;
  erro = '';
  aviso = '';
  desenhar();
  await agir(async () => {});
}

// ---------- Entrar ----------

function telaEntrar() {
  const sugestao = el('div', { class: 'cartao', hidden: true });
  return [
    el('div', { class: 'coluna', style: 'margin-top: 4vh; max-width: 460px' },
      el('p', { class: 'pequeno', style: 'font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase' }, 'Renova.AI · Administração'),
      el('h1', {}, 'Entrar na administração'),
      el('p', { class: 'suave' }, 'Usuários, pagamentos e configuração dos planos.')
    ),
    el('form', {
      class: 'coluna', style: 'gap: 14px; max-width: 460px',
      onsubmit: async (e) => {
        e.preventDefault();
        erro = '';
        try {
          await api('admin/entrar', 'POST', { chave: e.target.chave.value });
          entrou = true;
          await carregarAba();
        } catch (falha) {
          erro = falha.message;
        }
        desenhar();
      },
    },
      campo('Chave de administração', { id: 'chave', name: 'chave', type: 'password', required: true, autocomplete: 'current-password' }),
      erro && el('p', { class: 'erro', role: 'alert' }, erro),
      el('button', { class: 'botao', type: 'submit' }, 'Entrar')
    ),
    el('button', {
      class: 'link', style: 'align-self: flex-start',
      onclick: () => {
        const nova = chaveForte();
        sugestao.hidden = false;
        sugestao.replaceChildren(
          el('h3', {}, 'Chave sugerida'),
          el('p', { class: 'pequeno suave' }, 'Use só na primeira configuração: cadastre na Cloudflare como segredo com o nome ADMIN_KEY e guarde uma cópia em lugar seguro.'),
          el('div', { class: 'pix-codigo' }, nova),
          botaoCopiar(nova, 'Copiar chave')
        );
      },
    }, 'Primeira vez? Criar uma chave forte'),
    sugestao,
  ];
}

// ---------- Resumo ----------

const numero = (rotulo, valor, aoTocar, dica) =>
  el(aoTocar ? 'button' : 'div', { class: 'numero', onclick: aoTocar, title: dica },
    el('span', { class: 'pequeno suave' }, rotulo), el('strong', {}, valor));

function irParaUsuarios(filtro) {
  filtroUsuarios = filtro;
  busca = '';
  trocarAba('usuarios');
}

function grafico(serie) {
  const maior = Math.max(1, ...serie.map((m) => m.valor));
  return el('div', { class: 'grafico', role: 'img', 'aria-label': 'Receita dos últimos 12 meses' },
    serie.map((m, i) =>
      el('div', { class: 'coluna-barra' + (i === serie.length - 1 ? ' atual' : ''), title: `${m.rotulo}: ${reais(m.valor)} (${m.quantidade} pagamentos)` },
        el('span', {}, m.valor ? reais(m.valor).replace(/,\d\d$/, '') : ''),
        el('div', { style: `height: ${Math.round((m.valor / maior) * 100)}%` }),
        el('span', {}, m.rotulo.slice(0, 3))
      )
    )
  );
}

function abaResumo() {
  if (!resumo) return el('p', { class: 'suave' }, 'Carregando…');
  const r = resumo;
  const u = r.usuarios;
  const dif = r.receita.mes - r.receita.mesAnterior;
  return [
    !r.configurado && el('p', { class: 'aviso' }, 'Mercado Pago ainda não configurado: os personais veem os planos, mas não conseguem pagar. Veja a aba Configuração.'),
    el('div', { class: 'cartao escuro' },
      el('p', { class: 'suave' }, 'Recebido neste mês'),
      el('p', { class: 'grande' }, reais(r.receita.mes)),
      el('p', { class: 'pequeno suave' }, `Mês passado: ${reais(r.receita.mesAnterior)}${r.receita.mesAnterior ? ` (${dif >= 0 ? '+' : '−'}${reais(Math.abs(dif))})` : ''}. Total desde o início: ${reais(r.receita.total)}.`),
      el('p', { class: 'pequeno suave' }, `Receita recorrente estimada: ${reais(r.mrr)}/mês. Assinantes: ${['mensal', 'trimestral', 'semestral', 'anual'].map((pl) => `${r.assinantes.porPlano?.[pl] || 0} ${PLANO[pl].toLowerCase()}`).join(', ')}. ${r.assinantes.renovacaoAutomatica || 0} com renovação automática.`)
    ),
    el('div', { class: 'grade-numeros' },
      numero('Pix no mês', reais(r.receita.porMetodo.pix)),
      numero('Cartão no mês', reais(r.receita.porMetodo.cartao)),
      numero('Cartão automático no mês', reais(r.receita.porMetodo.recorrente || 0)),
      numero('Manual no mês', reais(r.receita.porMetodo.manual)),
      numero('Conversão do teste', r.conversao == null ? '—' : r.conversao + '%', null, 'Dos que terminaram o teste, quantos pagaram')
    ),
    avisoBackup(r.backup),
    el('div', { class: 'cartao' }, el('h3', {}, 'Receita dos últimos 12 meses'), grafico(r.receita.serie)),
    el('h2', {}, 'Usuários'),
    el('div', { class: 'grade-numeros' },
      numero('Total', String(u.total), () => irParaUsuarios('todos')),
      numero('Em teste', String(u.teste), () => irParaUsuarios('teste')),
      numero('Assinantes', String(u.ativa), () => irParaUsuarios('ativa')),
      numero('Cortesia', String(u.cortesia), () => irParaUsuarios('cortesia')),
      numero('Teste encerrado', String(u.testeEncerrado), () => irParaUsuarios('teste_encerrado')),
      numero('Plano vencido', String(u.vencida), () => irParaUsuarios('vencida')),
      numero('Suspensos', String(u.bloqueada), () => irParaUsuarios('bloqueada')),
      numero('Novos em 30 dias', String(u.novos30)),
      numero('Para chamar', String(u.chamar), () => irParaUsuarios('chamar'), 'Esperam uma mensagem sua')
    ),
    r.estornados30 > 0 && el('div', { class: 'cartao' },
      el('h3', {}, 'Estornos'),
      el('p', { class: 'suave' }, `${r.estornados30} ${r.estornados30 === 1 ? 'pagamento estornado ou contestado' : 'pagamentos estornados ou contestados'} nos últimos 30 dias. O acesso desses personais já foi reduzido pelo período estornado.`),
      el('button', { class: 'botao claro menor', onclick: () => { filtroPagamentos = 'reembolsado'; trocarAba('pagamentos'); } }, 'Ver pagamentos')
    ),
    (r.pendentes > 0 || r.divergentes > 0) && el('div', { class: 'cartao' },
      el('h3', {}, 'Pagamentos para olhar'),
      el('p', { class: 'suave' }, [r.pendentes && `${r.pendentes} pendente(s)`, r.divergentes && `${r.divergentes} com valor diferente do plano`].filter(Boolean).join(' e ') + '.'),
      el('button', { class: 'botao claro menor', onclick: () => { filtroPagamentos = r.divergentes ? 'divergente' : 'pendente'; trocarAba('pagamentos'); } }, 'Ver pagamentos')
    ),
    el('div', { class: 'cartao' },
      el('h3', {}, 'Vencem nos próximos 7 dias'),
      r.vencendo.length
        ? r.vencendo.map((v) => el('button', { class: 'linha entre link', style: 'text-decoration: none; width: 100%', onclick: () => abrirUsuario(v.id) },
            el('span', {}, `${v.nome} · ${PLANO[v.plano] || v.plano}`), el('span', { class: 'chip forte' }, v.diasRestantes === 1 ? '1 dia' : `${v.diasRestantes} dias`)))
        : el('p', { class: 'suave' }, 'Nenhum plano vence nesta semana.'),
      r.terminandoTeste > 0 && el('p', { class: 'pequeno suave' }, `${r.terminandoTeste} teste(s) grátis terminam em até 2 dias.`)
    ),
    cartaoExclusoes(r.exclusoes),
  ];
}

// Contas que os próprios personais apagaram (o registro guarda só o mínimo).
function cartaoExclusoes(x) {
  if (!x) return null;
  return el('div', { class: 'cartao' },
    el('div', { class: 'linha entre' },
      el('h3', {}, 'Contas excluídas'),
      el('span', { class: 'chip ' + (x.ultimos30 ? 'forte' : 'neutro') }, `${x.ultimos30} em 30 dias · ${x.total} no total`)
    ),
    x.recentes.length
      ? el('div', { class: 'tabela-rolagem' },
        el('table', { class: 'tabela' },
          el('thead', {}, el('tr', {}, ['Excluída em', 'Personal', 'Situação', 'Alunos', 'Usou desde', 'Motivo'].map((t) => el('th', { class: t === 'Alunos' ? 'num' : null }, t)))),
          el('tbody', {}, x.recentes.map((c) => el('tr', {},
            el('td', {}, dataHoraBR(c.em)),
            el('td', {}, c.nome || '—', el('br'), el('span', { class: 'pequeno suave' }, c.email || '')),
            el('td', {}, chip(SITUACAO[c.situacao] || ['neutro', c.situacao || '—']), c.plano && c.plano !== 'teste' ? el('p', { class: 'pequeno suave' }, PLANO[c.plano] || c.plano) : null),
            el('td', { class: 'num' }, String(c.alunos)),
            el('td', {}, dataBR(c.criadaEm)),
            el('td', {}, c.motivo || el('span', { class: 'suave' }, 'Não informou'), c.detalhe ? el('p', { class: 'pequeno suave' }, c.detalhe) : null)
          )))
        ))
      : el('p', { class: 'suave' }, 'Nenhuma conta foi excluída.'),
    el('p', { class: 'pequeno suave' }, 'Os dados da conta e dos alunos foram apagados. Ficam só o primeiro nome, o e-mail mascarado e estes números; os pagamentos da assinatura continuam na aba Pagamentos.')
  );
}

// No Resumo, só aparece quando a cópia de segurança semanal precisa de atenção.
function avisoBackup(b) {
  if (!b) return null;
  const dias = b.ultimo ? (Date.now() - Date.parse(b.ultimo.em)) / 86400000 : null;
  let texto = '';
  if (!b.configurado) texto = 'As cópias de segurança não estão ligadas (falta o KV "BACKUPS").';
  else if (b.ultimo && !b.ultimo.ok) texto = `A última cópia de segurança falhou (${dataHoraBR(b.ultimo.em)}): ${b.ultimo.erro}`;
  else if (dias != null && dias > 8) texto = `A última cópia de segurança tem ${Math.floor(dias)} dias.`;
  if (!texto) return null;
  return el('div', { class: 'aviso' }, texto + ' ', el('button', { class: 'link', style: 'min-height: 0', onclick: () => trocarAba('config') }, 'Ver cópias'));
}

function cartaoBackups() {
  if (!backups) return null;
  const u = backups.ultimo;
  const kb = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
  return el('div', { class: 'cartao' },
    el('h3', {}, 'Cópias de segurança'),
    el('p', { class: 'pequeno suave' }, `Todo domingo, às 3h, o app guarda uma cópia do banco inteiro. Cada semana vira um arquivo novo; ficam as ${backups.manter} mais recentes. Além disso, a Cloudflare permite voltar o banco a qualquer minuto dos últimos 7 dias.`),
    !backups.configurado && el('p', { class: 'aviso' }, 'O armazenamento das cópias (KV "BACKUPS") ainda não está ligado.'),
    u && el('p', { class: 'pequeno' }, u.ok ? `Última cópia: ${dataHoraBR(u.em)}.` : `A última tentativa falhou em ${dataHoraBR(u.em)}: ${u.erro}`),
    backups.backups.length
      ? el('div', { class: 'coluna', style: 'gap: 6px' }, backups.backups.map((b) => el('div', { class: 'linha entre' },
        el('span', {}, `${dataBR(b.criadoEm || b.data + 'T12:00:00Z')}`, el('span', { class: 'pequeno suave' }, b.tamanho ? ` · ${kb(b.tamanho)} · ${b.linhas} registros` : '')),
        el('a', { class: 'link', href: '/api/admin/backups/' + b.data, download: '' }, 'Baixar')
      )))
      : backups.configurado && el('p', { class: 'suave' }, 'Nenhuma cópia ainda. A primeira sai no próximo domingo, ou faça uma agora.'),
    backups.configurado && el('button', {
      class: 'botao claro menor',
      onclick: () => agir(async () => { await api('admin/backups', 'POST', {}); backups = await api('admin/backups'); }, 'Cópia feita.'),
    }, 'Fazer uma cópia agora'),
    el('p', { class: 'pequeno suave' }, 'Para restaurar uma cópia, siga o passo a passo do README do projeto (scripts/restaurar-backup.mjs).')
  );
}

// ---------- Visitas ----------

const PERIODOS = [[1, 'Hoje'], [7, '7 dias'], [28, '28 dias'], [90, '90 dias']];
const ACOES = {
  page_view: 'Abriu a página', session_start: 'Começou uma visita', first_visit: 'Primeira visita', user_engagement: 'Ficou lendo a página', scroll: 'Rolou até o fim', click: 'Saiu por um link',
  clique_testar: 'Tocou em Testar grátis', clique_ver_planos: 'Tocou em Ver planos', clique_assinar: 'Tocou em Assinar', clique_instalar: 'Tocou em Instalar', clique_contato: 'Tocou em Contato',
  sign_up: 'Criou a conta', assinatura_paga: 'Pagou a assinatura',
};
const APARELHOS = { mobile: 'Celular', desktop: 'Computador', tablet: 'Tablet', 'smart tv': 'TV' };
const nomeOrigem = (n) => (!n || n === '(direct) / (none)' ? 'Direto ou não identificada' : n);
const inteiro = (n) => Number(n || 0).toLocaleString('pt-BR');
const duracao = (s) => (s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`);

function tabelaVisitas(titulo, colunas, linhas, vazio, nota) {
  return el('div', { class: 'cartao' },
    el('h3', {}, titulo),
    linhas.length
      ? el('div', { class: 'tabela-rolagem' }, el('table', { class: 'tabela justa' },
        el('thead', {}, el('tr', {}, colunas.map((c, i) => el('th', { class: i ? 'num' : null }, c)))),
        el('tbody', {}, linhas.map((l) => el('tr', {}, l.map((v, i) => el('td', { class: i ? 'num' : null }, i ? inteiro(v) : v)))))))
      : el('p', { class: 'suave' }, vazio),
    nota && el('p', { class: 'pequeno suave' }, nota)
  );
}

function graficoVisitas(serie) {
  const maior = Math.max(1, ...serie.map((s) => s.valor));
  return el('div', { class: 'grafico', role: 'img', 'aria-label': serie.map((s) => `${s.nome}: ${s.valor}`).join(', ') },
    serie.map((s) => el('div', { class: 'coluna-barra', title: `${s.nome}: ${inteiro(s.valor)}` },
      el('span', {}, s.valor ? inteiro(s.valor) : ''),
      el('div', { style: `height: ${Math.round((s.valor / maior) * 100)}%` }),
      el('span', {}, s.rotulo))));
}

// Até 14 dias, uma barra por dia; acima disso, uma por semana. Dias sem visita entram com zero.
function serieDeVisitas(g) {
  const porDia = new Map(g.porDia.map((x) => [x.dia, x.visitas]));
  const fim = Date.parse(dataCampo(new Date().toISOString()) + 'T12:00:00Z');
  const dias = Array.from({ length: g.dias }, (_, i) => new Date(fim - (g.dias - 1 - i) * 86400000).toISOString().slice(0, 10));
  const curto = (d) => d.slice(8, 10) + '/' + d.slice(5, 7);
  if (g.dias <= 14) return dias.map((d) => ({ nome: curto(d), rotulo: curto(d), valor: porDia.get(d) || 0 }));
  const semanas = [];
  for (let i = dias.length; i > 0; i -= 7) {
    const s = dias.slice(Math.max(0, i - 7), i);
    semanas.unshift({ nome: `${curto(s[0])} a ${curto(s.at(-1))}`, rotulo: curto(s[0]), valor: s.reduce((n, d) => n + (porDia.get(d) || 0), 0) });
  }
  return semanas;
}

function blocoAnalytics(g) {
  if (!g.configurado) {
    return el('div', { class: 'aviso' }, 'Falta ligar a leitura do Google Analytics. Enquanto isso, as visitas continuam sendo registradas no Google e aparecem aqui assim que a leitura for ligada (segredo GA_CREDENCIAL na Cloudflare).');
  }
  if (g.erro) return el('div', { class: 'aviso', role: 'alert' }, g.erro);
  const t = g.totais;
  const antes = g.anterior;
  const acao = (nome) => g.acoes.find((a) => a.nome === nome)?.total || 0;
  const comparar = (agora, antigo) => `${antigo === agora ? 'Igual ao' : agora > antigo ? 'Acima do' : 'Abaixo do'} período anterior (${inteiro(antigo)})`;
  const doFunil = (l, nome) => [nome, l.visitas, l.testar, l.contas, l.assinaturas];
  return [
    el('div', { class: 'cartao escuro' },
      el('p', { class: 'suave' }, 'Visitas à página de vendas'),
      el('p', { class: 'grande' }, inteiro(t.visitas)),
      el('p', { class: 'pequeno suave' }, `${comparar(t.visitas, antes.visitas)}. Pessoas na página nos últimos 30 minutos: ${inteiro(g.agora)}.`)
    ),
    el('div', { class: 'grade-numeros' },
      numero('Visitantes', inteiro(t.visitantes), null, comparar(t.visitantes, antes.visitantes)),
      numero('Visitantes novos', inteiro(t.novos)),
      numero('Tocaram em Testar grátis', inteiro(acao('clique_testar'))),
      numero('Contas criadas', inteiro(acao('sign_up'))),
      numero('Assinaturas pagas', inteiro(acao('assinatura_paga'))),
      numero('Páginas abertas', inteiro(t.telas)),
      numero('Tempo médio da visita', duracao(t.segundos)),
      numero('Visitas com interesse', t.engajamento + '%', null, 'Ficaram mais de 10 segundos ou fizeram alguma ação importante')
    ),
    g.dias > 1 && el('div', { class: 'cartao' }, el('h3', {}, g.dias <= 14 ? 'Visitas por dia' : 'Visitas por semana'), graficoVisitas(serieDeVisitas(g))),
    tabelaVisitas('Por vídeo', ['Vídeo', 'Visitas', 'Testar', 'Contas', 'Pagaram'], g.videos.map((v) => doFunil(v, v.nome)), 'Nenhuma visita veio de um link com o nome do vídeo.', 'O nome vem do final do link de cada vídeo (utm_content).'),
    tabelaVisitas('De onde vieram', ['Origem', 'Visitas', 'Testar', 'Contas', 'Pagaram'], g.origens.map((o) => doFunil(o, nomeOrigem(o.nome))), 'Nenhuma visita no período.'),
    tabelaVisitas('O que fizeram na página', ['Ação', 'Vezes', 'Pessoas'], g.acoes.map((a) => [ACOES[a.nome] || a.nome, a.total, a.pessoas]), 'Nenhuma ação no período.'),
    tabelaVisitas('Cidades', ['Cidade', 'Visitantes'], g.cidades.map((c) => [c.nome || 'Não identificada', c.total]), 'Nenhuma visita no período.'),
    tabelaVisitas('Aparelhos', ['Aparelho', 'Visitantes'], g.aparelhos.map((c) => [APARELHOS[c.nome] || c.nome || 'Não identificado', c.total]), 'Nenhuma visita no período.'),
    g.horas.length > 0 && tabelaVisitas('Horários com mais visitas', ['Horário', 'Visitas'], [...g.horas].sort((a, b) => b.visitas - a.visitas).slice(0, 5).map((h) => [`${h.hora}h`, h.visitas]), ''),
    el('p', { class: 'pequeno suave' }, `Google Analytics, lido em ${dataHoraBR(g.em)}. O Google pode levar de 24 a 48 horas para fechar os números de um dia. Quem desliga a medição ou usa bloqueador não é contado.`),
  ];
}

function abaVisitas() {
  return [
    el('div', { class: 'filtros' }, PERIODOS.map(([dias, rotulo]) =>
      el('button', { class: 'filtro', 'aria-pressed': String(diasVisitas === dias), onclick: () => { diasVisitas = dias; visitas = null; desenhar(); agir(async () => {}); } }, rotulo))),
    ...(visitas
      ? [
        el('h2', {}, 'Página de vendas'),
        blocoAnalytics(visitas.analytics),
        el('h2', {}, 'Uso do app'),
        tabelaVisitas('Painel dos personais', ['Aba', 'Aberturas'], visitas.uso.painel.map((x) => [x.nome, x.total]), ''),
        tabelaVisitas('Páginas dos alunos', ['Página', 'Aberturas'], visitas.uso.alunos.map((x) => [x.nome, x.total]), '', 'Contador do próprio Renova.AI: só a quantidade de aberturas, sem registrar quem abriu.'),
      ]
      : [el('p', { class: 'suave' }, 'Carregando…')]),
  ];
}

// ---------- Usuários ----------

async function abrirUsuario(id) {
  aba = 'usuarios';
  aberto = id;
  codigo = null;
  tipoMensagem = null;
  erro = '';
  aviso = '';
  desenhar();
  await agir(async () => {});
}

const paraChamar = (u) => !!u.momento && !u.contatos[u.momento];
const noFiltroUsuarios = (u, f) => (f === 'todos' ? true : f === 'chamar' ? paraChamar(u) : f === 'novidades' ? u.novidades : u.situacao === f);

function usuariosFiltrados() {
  const termo = busca.trim().toLowerCase();
  const numeros = termo.replace(/\D/g, '');
  return (usuarios || []).filter((u) =>
    noFiltroUsuarios(u, filtroUsuarios) &&
    (!termo || u.nome.toLowerCase().includes(termo) || u.email.includes(termo) || u.slug.includes(termo) || (numeros.length > 3 && u.celular.includes(numeros)))
  );
}

// Mensagem pronta para o personal: WhatsApp quando há celular, e-mail sempre. O texto pode mudar antes do envio.
function cartaoMensagem(u) {
  const tipos = Object.keys(MOMENTOS).filter((t) => t !== 'novidade' || u.novidades);
  const tipo = tipos.includes(tipoMensagem) ? tipoMensagem : u.momento || (u.novidades ? 'novidade' : 'parado');
  const enviada = u.contatos[tipo];
  const pronto = textoMensagem(tipo, u, location.origin);
  const texto = el('textarea', { id: 'mensagem', rows: '9', value: pronto });
  const zap = u.celular && el('a', { class: 'botao menor', target: '_blank', rel: 'noopener' }, 'Enviar pelo WhatsApp');
  const email = el('a', { class: 'botao menor' + (u.celular ? ' claro' : '') }, 'Enviar por e-mail');
  const links = () => {
    if (zap) zap.href = `https://wa.me/${u.celular}?text=${encodeURIComponent(texto.value)}`;
    email.href = `mailto:${u.email}?subject=${encodeURIComponent(MOMENTOS[tipo].assunto)}&body=${encodeURIComponent(texto.value)}`;
  };
  texto.addEventListener('input', () => { links(); falta.hidden = true; });
  links();
  const anotar = (e) => {
    const vazia = !texto.value.trim() || (tipo === 'livre' && texto.value.trim() === pronto.trim());
    if (vazia || texto.value.includes('[escreva aqui')) {
      e.preventDefault();
      texto.focus();
      erro = '';
      aviso = '';
      falta.textContent = vazia ? 'Escreva a mensagem antes de enviar.' : 'Escreva a novidade no lugar do texto entre colchetes.';
      falta.hidden = false;
      return;
    }
    tipoMensagem = tipo;
    // Espera o WhatsApp ou o e-mail abrir antes de redesenhar a tela.
    setTimeout(() => agir(() => api(`admin/usuarios/${u.id}`, 'PUT', { acao: 'contato', tipo }), 'Mensagem anotada como enviada.'), 300);
  };
  for (const b of [zap, email]) b && b.addEventListener('click', anotar);
  const falta = el('p', { class: 'erro', role: 'alert', hidden: true });
  return el('div', { class: 'cartao' },
    el('h3', {}, 'Falar com o personal'),
    el('p', { class: 'pequeno suave' }, `${u.celular ? 'Celular: ' + formatarWhats(u.celular) : 'Sem celular cadastrado: a mensagem vai por e-mail'}. ${u.novidades ? 'Aceita novidades e ofertas.' : 'Não autorizou novidades e ofertas: envie só ajuda e avisos da conta.'}`),
    el('div', { class: 'filtros' }, tipos.map((t) =>
      el('button', { class: 'filtro', type: 'button', 'aria-pressed': String(t === tipo), onclick: () => { tipoMensagem = t; desenhar(); } }, MOMENTOS[t].nome))),
    el('div', { class: 'campo' }, el('label', { for: 'mensagem' }, 'Mensagem'), texto),
    falta,
    el('div', { class: 'acoes' }, zap, email, botaoCopiar(() => texto.value, 'Copiar')),
    enviada
      ? el('p', { class: 'pequeno suave' }, `Enviada em ${dataHoraBR(enviada)}. `,
        el('button', { class: 'link', type: 'button', style: 'min-height: 0', onclick: () => { tipoMensagem = tipo; agir(() => api(`admin/usuarios/${u.id}`, 'PUT', { acao: 'contato', tipo, desfazer: true }), 'Anotação desfeita.'); } }, 'Não enviei'))
      : el('p', { class: 'pequeno suave' }, 'Use o WhatsApp e o e-mail do Renova.AI neste aparelho.')
  );
}

function abaUsuarios() {
  if (!usuarios) return el('p', { class: 'suave' }, 'Carregando…');
  if (aberto) return detalheUsuario();
  const lista = usuariosFiltrados();
  const entrada = el('input', {
    class: 'campo-busca', type: 'search', placeholder: 'Buscar por nome, celular, e-mail ou link', value: busca, 'aria-label': 'Buscar usuário',
    oninput: (e) => { busca = e.target.value; desenharMantendoFoco(e.target); },
  });
  return [
    entrada,
    el('div', { class: 'filtros' },
      [['todos', 'Todos'], ['chamar', 'Para chamar'], ...Object.entries(SITUACAO).map(([k, [, t]]) => [k, t]), ['novidades', 'Aceitam novidades']].map(([id, rotulo]) =>
        el('button', { class: 'filtro', 'aria-pressed': String(filtroUsuarios === id), onclick: () => { filtroUsuarios = id; desenhar(); } },
          `${rotulo} (${usuarios.filter((u) => noFiltroUsuarios(u, id)).length})`))
    ),
    lista.length
      ? el('div', { class: 'tabela-rolagem' },
          el('table', { class: 'tabela' },
            el('thead', {}, el('tr', {}, ['Personal', 'Situação', 'Acesso até', 'Alunos', 'Total pago', 'Criado em'].map((t, i) => el('th', { class: i >= 3 && i <= 4 ? 'num' : null }, t)))),
            el('tbody', {}, lista.map((u) =>
              el('tr', { class: 'clicavel', tabindex: '0', onclick: () => abrirUsuario(u.id), onkeydown: (e) => { if (e.key === 'Enter') abrirUsuario(u.id); } },
                el('td', {}, el('strong', {}, u.nome), el('br'), el('span', { class: 'pequeno suave' }, u.celular ? formatarWhats(u.celular) : u.email), paraChamar(u) ? [el('br'), el('span', { class: 'pequeno' }, '💬 ' + MOMENTOS[u.momento].nome)] : null),
                el('td', {}, chip(SITUACAO[u.situacao]), u.plano !== 'teste' && u.situacao !== 'cortesia' ? el('span', { class: 'pequeno suave' }, ' ' + (PLANO[u.plano] || '')) : null),
                el('td', {}, u.situacao === 'cortesia' ? 'Sem prazo' : dataBR(u.acessoAte)),
                el('td', { class: 'num' }, String(u.alunos)),
                el('td', { class: 'num' }, reais(u.totalPago)),
                el('td', {}, dataBR(u.criadoEm))
              )
            ))
          )
        )
      : el('p', { class: 'suave' }, 'Nenhum usuário encontrado.'),
  ];
}

function desenharMantendoFoco(entrada) {
  const posicao = entrada.selectionStart;
  desenhar();
  const nova = document.querySelector('.campo-busca');
  if (nova) {
    nova.focus();
    nova.setSelectionRange(posicao, posicao);
  }
}

function telaCodigo() {
  const mensagem =
    `Oi, ${codigo.nome.split(' ')[0]}! Seu novo código de recuperação do Renova AI é ${codigo.codigo}. ` +
    `Abra ${location.origin}/painel, toque em "Esqueci minha senha" e use esse código para criar uma senha nova.`;
  return el('div', { class: 'cartao' },
    el('h3', {}, 'Código de recuperação gerado'),
    el('p', { class: 'pequeno suave' }, 'O código anterior deixou de valer. Envie somente para o e-mail cadastrado: quem tiver este código consegue entrar e trocar a chave Pix.'),
    el('div', { class: 'cartao escuro centro' },
      el('p', { style: "font-family: 'Space Grotesk', sans-serif; font-weight: 700; font-size: 24px; letter-spacing: 0.06em" }, codigo.codigo)
    ),
    el('div', { class: 'acoes' },
      botaoCopiar(codigo.codigo, 'Copiar só o código'),
      botaoCopiar(mensagem, 'Copiar mensagem pronta'),
      el('a', { class: 'botao menor', href: `mailto:${codigo.email}?subject=${encodeURIComponent('Seu acesso ao Renova.AI')}&body=${encodeURIComponent(mensagem)}` }, 'Abrir e-mail')
    )
  );
}

function detalheUsuario() {
  const u = usuarios.find((x) => x.id === aberto);
  if (!u) return el('p', { class: 'suave' }, 'Usuário não encontrado.');
  const acao = (dados, mensagem) => agir(() => api(`admin/usuarios/${u.id}`, 'PUT', dados), mensagem);
  const seus = (pagamentos || []).filter((g) => g.personal?.id === u.id);
  const plano = el('select', { id: 'plano-manual', name: 'plano' }, ['mensal', 'trimestral', 'semestral', 'anual'].map((pl) => el('option', { value: pl }, PLANO[pl])));
  const valorManual = el('input', { id: 'valor-manual', name: 'valor', inputmode: 'decimal', value: config ? paraCampo(config.config.mensal) : '24,90' });
  plano.addEventListener('change', () => {
    if (config) valorManual.value = paraCampo(config.config[plano.value]);
  });
  if (!config) api('admin/config').then((c) => { config = c; valorManual.value = paraCampo(c.config[plano.value]); }).catch(() => {});

  return [
    el('button', { class: 'link', style: 'align-self: flex-start', onclick: () => { aberto = null; codigo = null; erro = ''; aviso = ''; desenhar(); } }, '← Todos os usuários'),
    el('div', { class: 'admin-topo' },
      el('div', {}, el('h2', {}, u.nome), el('p', { class: 'suave' }, `${u.email} · ${location.host}/c/${u.slug}`)),
      chip(SITUACAO[u.situacao])
    ),
    el('div', { class: 'grade-numeros' },
      numero('Plano', u.situacao === 'cortesia' ? 'Cortesia' : PLANO[u.plano] || u.plano),
      numero('Acesso até', u.situacao === 'cortesia' ? 'Sem prazo' : dataBR(u.acessoAte)),
      numero('Renovação automática', u.renovacao === 'ativa' ? `Ativa${u.proximaCobranca ? ' · ' + dataBR(u.proximaCobranca) : ''}` : u.renovacao === 'pausada' ? 'Pausada' : 'Não'),
      numero('Dias restantes', u.situacao === 'cortesia' ? '—' : String(u.diasRestantes)),
      numero('Alunos', String(u.alunos)),
      numero('Total pago', reais(u.totalPago)),
      numero('Conta criada', dataBR(u.criadoEm))
    ),
    codigo && telaCodigo(),
    cartaoMensagem(u),
    el('div', { class: 'cartao' },
      el('h3', {}, 'Acesso'),
      el('div', { class: 'acoes' },
        el('button', { class: 'botao claro menor', onclick: () => acao({ acao: 'dias', dias: 7 }, '7 dias acrescentados.') }, '+7 dias'),
        el('button', { class: 'botao claro menor', onclick: () => acao({ acao: 'dias', dias: 30 }, '30 dias acrescentados.') }, '+30 dias'),
        el('button', { class: 'botao claro menor', onclick: () => acao({ acao: 'cortesia', ativa: !u.cortesia }, u.cortesia ? 'Cortesia removida.' : 'Acesso liberado sem prazo.') }, u.cortesia ? 'Tirar cortesia' : 'Liberar como cortesia'),
        el('button', { class: 'botao claro menor', onclick: () => acao({ acao: 'bloquear', ativo: !u.bloqueado }, u.bloqueado ? 'Conta reativada.' : 'Conta suspensa.') }, u.bloqueado ? 'Reativar conta' : 'Suspender conta'),
        u.renovacao && el('button', { class: 'botao claro menor', onclick: () => acao({ acao: 'conferirRenovacao' }, 'Renovação conferida no Mercado Pago.') }, 'Conferir renovação'),
        u.renovacao && el('button', { class: 'botao claro menor', onclick: () => acao({ acao: 'cancelarRenovacao' }, 'Renovação automática cancelada. O acesso continua até a data final.') }, 'Cancelar renovação automática')
      ),
      el('form', {
        class: 'linha', style: 'align-items: flex-end; flex-wrap: wrap',
        onsubmit: (e) => { e.preventDefault(); acao({ acao: 'ate', data: e.target.data.value }, 'Data final atualizada.'); },
      },
        el('div', { class: 'cresce' }, campo('Acesso até (data final)', { id: 'data-final', name: 'data', type: 'date', required: true, value: dataCampo(u.acessoAte) })),
        el('button', { class: 'botao menor', type: 'submit', style: 'width: auto; padding: 0 20px' }, 'Salvar data')
      ),
      el('p', { class: 'pequeno suave' }, 'Cortesia libera o painel sem prazo e sem pagamento. Suspender trava o painel; os links dos alunos continuam funcionando.')
    ),
    el('form', {
      class: 'cartao',
      onsubmit: (e) => {
        e.preventDefault();
        const valor = paraCentavos(valorManual.value);
        agir(() => api(`admin/usuarios/${u.id}/pagamento`, 'POST', { plano: plano.value, valor, observacao: e.target.observacao.value }), 'Pagamento registrado e acesso liberado.');
      },
    },
      el('h3', {}, 'Registrar pagamento recebido por fora'),
      el('p', { class: 'pequeno suave' }, 'Para quem pagou direto (Pix na sua conta, dinheiro). Soma o período do plano ao acesso.'),
      el('div', { class: 'dupla' },
        el('div', { class: 'campo' }, el('label', { for: 'plano-manual' }, 'Plano'), plano),
        el('div', { class: 'campo' }, el('label', { for: 'valor-manual' }, 'Valor recebido (R$)'), valorManual)
      ),
      campo('Observação', { id: 'observacao', name: 'observacao', maxlength: '200', placeholder: 'Ex.: Pix recebido em 17/11' }),
      el('button', { class: 'botao menor', type: 'submit' }, 'Registrar pagamento')
    ),
    el('div', { class: 'cartao' },
      el('h3', {}, 'Senha'),
      el('p', { class: 'pequeno suave' }, 'Antes, confirme que o pedido veio do e-mail cadastrado.'),
      el('button', {
        class: 'botao claro menor',
        onclick: () => agir(async () => { codigo = await api('admin/codigo', 'POST', { email: u.email }); }),
      }, 'Gerar código de recuperação')
    ),
    el('h3', {}, 'Pagamentos deste usuário'),
    seus.length ? tabelaPagamentos(seus, false) : el('p', { class: 'suave' }, 'Nenhum pagamento ainda.'),
  ];
}

// ---------- Pagamentos ----------

function tabelaPagamentos(lista, comUsuario = true) {
  return el('div', { class: 'tabela-rolagem' },
    el('table', { class: 'tabela' },
      el('thead', {}, el('tr', {}, [
        'Data', comUsuario && 'Personal', 'Plano', 'Forma', 'Valor', 'Pago pelo cliente', 'Status', '',
      ].filter((t) => t !== false).map((t) => el('th', { class: ['Valor', 'Pago pelo cliente'].includes(t) ? 'num' : null }, t)))),
      el('tbody', {}, lista.map((g) =>
        el('tr', {},
          el('td', {}, dataHoraBR(g.aprovadoEm || g.criadoEm)),
          comUsuario && el('td', {}, g.personal?.excluida
            ? el('span', { class: 'suave' }, 'Conta excluída')
            : [el('button', { class: 'link', style: 'min-height: 0; text-align: left', onclick: () => abrirUsuario(g.personal.id) }, g.personal.nome), el('br'), el('span', { class: 'pequeno suave' }, g.personal.email)]),
          el('td', {}, PLANO[g.plano] || g.plano),
          el('td', {}, METODO[g.metodo] || g.metodo, g.parcelas > 1 ? el('span', { class: 'pequeno suave' }, ` ${g.parcelas}x`) : null),
          el('td', { class: 'num' }, reais(g.valor)),
          el('td', { class: 'num' }, g.valorPago ? reais(g.valorPago) : '—'),
          el('td', {}, chip(STATUS[g.status] || ['neutro', g.status]), g.observacao ? el('p', { class: 'pequeno suave' }, g.observacao) : null),
          el('td', {}, ['pendente', 'aguardando', 'divergente'].includes(g.status) && g.metodo !== 'manual'
            ? el('button', { class: 'link', style: 'min-height: 0', onclick: () => agir(() => api(`admin/pagamentos/${g.id}/verificar`, 'POST', {}), 'Pagamento conferido no Mercado Pago.') }, 'Conferir')
            : null)
        )
      ))
    )
  );
}

function abaPagamentos() {
  if (!pagamentos) return el('p', { class: 'suave' }, 'Carregando…');
  const lista = pagamentos.filter((g) => filtroPagamentos === 'todos' || g.status === filtroPagamentos);
  const aprovados = lista.filter((g) => g.status === 'aprovado');
  const contar = (s) => pagamentos.filter((g) => g.status === s).length;
  const opcoes = [['todos', 'Todos'], ...Object.entries(STATUS).filter(([k]) => k !== 'aguardando' || incluirNaoConcluidos).map(([k, [, t]]) => [k, t])];
  return [
    el('div', { class: 'filtros' },
      opcoes.map(([id, rotulo]) => el('button', { class: 'filtro', 'aria-pressed': String(filtroPagamentos === id), onclick: () => { filtroPagamentos = id; desenhar(); } },
        rotulo + ` (${id === 'todos' ? pagamentos.length : contar(id)})`))
    ),
    el('label', { class: 'marca' },
      el('input', { type: 'checkbox', checked: incluirNaoConcluidos, onchange: (e) => { incluirNaoConcluidos = e.target.checked; if (!incluirNaoConcluidos && filtroPagamentos === 'aguardando') filtroPagamentos = 'todos'; agir(async () => {}); } }),
      el('span', {}, 'Mostrar checkouts abertos e não concluídos')
    ),
    aprovados.length > 0 && el('p', { class: 'pequeno suave' }, `${aprovados.length} aprovado(s) nesta lista, somando ${reais(aprovados.reduce((t, g) => t + g.valor, 0))}. "Pago pelo cliente" inclui os juros do parcelamento, que ficam com o Mercado Pago.`),
    lista.length ? tabelaPagamentos(lista) : el('p', { class: 'suave' }, 'Nenhum pagamento por aqui.'),
  ];
}

// ---------- Configuração ----------

function abaConfig() {
  if (!config) return el('p', { class: 'suave' }, 'Carregando…');
  const c = config.config;
  const t = config.planos;
  return [
    el('form', {
      class: 'cartao',
      onsubmit: (e) => {
        e.preventDefault();
        const f = e.target;
        agir(async () => {
          config = await api('admin/config', 'PUT', {
            mensal: paraCentavos(f.mensal.value),
            trimestral: paraCentavos(f.trimestral.value),
            semestral: paraCentavos(f.semestral.value),
            anual: paraCentavos(f.anual.value),
            diasTeste: Number(f.diasTeste.value),
            descontoPix: Number(f.descontoPix.value),
            parcelasMax: Number(f.parcelasMax.value),
          });
        }, 'Configuração salva. Vale para os próximos pagamentos e para as contas criadas a partir de agora.');
      },
    },
      el('h3', {}, 'Planos e preços'),
      el('div', { class: 'dupla' },
        campo('Plano mensal (R$)', { id: 'mensal', name: 'mensal', inputmode: 'decimal', required: true, value: paraCampo(c.mensal) }),
        campo('Plano trimestral (R$)', { id: 'trimestral', name: 'trimestral', inputmode: 'decimal', required: true, value: paraCampo(c.trimestral) })
      ),
      el('div', { class: 'dupla' },
        campo('Plano semestral (R$)', { id: 'semestral', name: 'semestral', inputmode: 'decimal', required: true, value: paraCampo(c.semestral) }),
        campo('Plano anual (R$)', { id: 'anual', name: 'anual', inputmode: 'decimal', required: true, value: paraCampo(c.anual) })
      ),
      el('div', { class: 'dupla' },
        campo('Dias de teste grátis', { id: 'diasTeste', name: 'diasTeste', type: 'number', min: '0', max: '90', required: true, value: String(c.diasTeste) }),
        campo('Desconto no Pix (%)', { id: 'descontoPix', name: 'descontoPix', type: 'number', min: '0', max: '50', required: true, value: String(c.descontoPix) })
      ),
      campo('Limite de parcelas no cartão', { id: 'parcelasMax', name: 'parcelasMax', type: 'number', min: '1', max: '12', required: true, value: String(c.parcelasMax) }, 'input',
        'Cada plano parcela até o seu número de meses (trimestral 3x, semestral 6x, anual 12x), sem passar deste limite. Vale só para o cartão sem renovação automática; os juros ficam por conta de quem paga.'),
      el('p', { class: 'pequeno suave' },
        'Hoje o personal vê: ' + ['mensal', 'trimestral', 'semestral', 'anual'].filter((pl) => t[pl]).map((pl) => `${PLANO[pl].toLowerCase()} ${reais(t[pl].cartao)} (Pix ${reais(t[pl].pix)}${t[pl].parcelas > 1 ? `, até ${t[pl].parcelas}x` : ''})`).join('; ') + '.'),
      el('button', { class: 'botao menor', type: 'submit' }, 'Salvar configuração')
    ),
    el('div', { class: 'cartao' },
      el('h3', {}, 'Integração com o Mercado Pago'),
      el('p', {}, config.configurado ? '✓ Token de acesso configurado.' : '✗ Falta o token de acesso.'),
      el('p', {}, config.avisoProtegido ? '✓ Avisos de pagamento com assinatura conferida.' : '○ Assinatura dos avisos não configurada (opcional).'),
      el('p', {}, config.chavePublica ? '✓ Chave pública configurada: renovação automática no cartão disponível.' : '✗ Falta a chave pública (MP_PUBLIC_KEY): a renovação automática fica escondida para os personais.'),
      el('p', { class: 'pequeno suave' },
        'Na Cloudflare, em Settings > Variables and Secrets, cadastre: MP_ACCESS_TOKEN (Access Token de produção), MP_PUBLIC_KEY (Public Key de produção) e MP_WEBHOOK_SECRET (assinatura secreta dos webhooks). ' +
        `O endereço dos avisos é ${location.origin}/api/assinatura/webhook, com os eventos "Pagamentos (legacy)" e "Planos e assinaturas".`)
    ),
    cartaoBackups(),
  ];
}

// ---------- Montagem ----------

function desenhar() {
  document.body.classList.add('admin');
  if (entrou === null) return montar(el('p', { class: 'suave' }, 'Carregando…'));
  if (!entrou) return montar(telaEntrar());
  const abas = [['resumo', 'Resumo'], ['usuarios', 'Usuários'], ['pagamentos', 'Pagamentos'], ['visitas', 'Visitas'], ['config', 'Configuração']];
  const conteudo = { resumo: abaResumo, usuarios: abaUsuarios, pagamentos: abaPagamentos, visitas: abaVisitas, config: abaConfig }[aba];
  montar(
    el('header', { class: 'admin-topo' },
      el('div', { class: 'cabeca' },
        el('img', { class: 'cabeca-icone', src: '/icones/icone-192.png', alt: '' }),
        el('div', {}, el('p', { class: 'logo-texto' }, 'Renova', el('span', {}, '.AI')), el('h1', {}, 'Administração'))
      ),
      el('button', { class: 'link', onclick: async () => { await api('admin/sair', 'POST', {}).catch(() => {}); entrou = false; erro = ''; desenhar(); } }, 'Sair')
    ),
    el('nav', { class: 'abas', 'aria-label': 'Seções da administração' },
      abas.map(([id, rotulo]) => el('button', { class: 'aba', 'aria-pressed': String(aba === id), onclick: () => trocarAba(id) }, rotulo))
    ),
    erro && el('p', { class: 'erro', role: 'alert' }, erro),
    aviso && el('p', { class: 'aviso', role: 'status' }, aviso),
    conteudo()
  );
}

desenhar();
try {
  await carregarAba();
  entrou = true;
} catch (e) {
  entrou = false;
  if (e.status !== 401) erro = e.message;
}
desenhar();
