// Painel do personal: renovações, agenda, novos alunos, arte e conta.
import { api, el, icone, campo, meses, reais, paraCentavos, copiar, montar, formatarWhats, mascararWhats, avisoFlutuante } from './comum.js';
import { iniciarInstalacao, avisoInstalar, secaoInstalar } from './instalar.js';
import { blocoPlanos, blocoRenovacao, textoSituacao, voltaDoCheckout, avisoPagamento, ocupado, escolherPlanoInicial } from './planos.js';
import { registrarConversao } from './medicao.js';
import { contarTela } from './uso.js';
import { cartaoSuporte, botoesSuporte } from './suporte.js';
import { abrirLeitorComprovante, abrirSeCompartilhado } from '../comprovante/leitor-ui.js';
import { DIAS, DIAS_CURTOS, ORDEM_DIAS, DURACOES, rotuloHora, chaveHorario, horariosDaGrade, horariosDoDia, resumoHorarios, textoHorariosLivres, minutos, paraHora, problemasDaAgenda, periodosDosHorarios, MAX_PERIODOS, MAX_AVULSOS, nomesCurtos, textoDaCelula, resumoOcupacao, faixasDa, FAIXAS_PADRAO } from './agenda.js';
import { aniversariantesDoDia, proximosAniversarios, mensagemParabens, juntarNomes, rotuloNascimento, ehAniversario } from './aniversario.js';
import { campoAniversario } from './campo-aniversario.js';
import { estadoDoPush, ativarPush, desativarPush, confirmarInscricao, testarPush } from './notificacoes.js';
import { modeloPadrao, faltaNoModelo, textosCondicoes, DESISTENCIA, GRUPOS, GRUPOS_DA_MODALIDADE, FORMAS, LIMITES, TITULO_PROFISSIONAL } from './proposta-modelo.js';

let dados = null; // { personal, hoje, mesAtual, resumo, financeiro, alunos, agenda, frases, propostas }
let aba = 'inicio';
let mesVisto = null; // mês mostrado no dashboard (posição em dados.financeiro.meses)
let filtro = 'todos';
let busca = '';
let modalidadeVista = 'todas'; // filtro da lista de alunos: todas, presencial ou online
let desfazer = null; // último pagamento marcado, para poder desfazer
let erro = '';
let modoConta = 'entrar';
let contaDigitada = {}; // o que a pessoa já preencheu ao entrar ou criar a conta (menos a senha)
let contaExistente = false; // tentou criar conta com um e-mail já cadastrado
let planoPedido = false; // veio da página de vendas para assinar: os planos abrem antes do primeiro acesso
let sugestoes = [];
let codigoNovo = ''; // código de recuperação recém-gerado, mostrado uma vez
let apagarAberto = false; // formulário de apagar a conta aberto
let contaApagada = false; // aviso na tela de entrar depois de apagar a conta
let folha = null; // janela aberta por cima: fila de lembretes, aluno, pagamento, cadastro, pausas ou planos
let travado = null; // { erro, assinatura } quando o teste ou o plano acabou
let planos = null; // valores e situação da assinatura (GET /api/assinatura)
let msgPagamento = null; // resultado da volta do checkout
let pagadores = null; // quem paga por algum aluno ("Maria paga pelo Lucas"), para o leitor de comprovantes
let versaoFoto = Date.now(); // muda só quando o personal troca a foto (evita recarregar a imagem a cada toque)

const P = () => dados.personal.nome;
const linkAluno = (a) => `${location.origin}/a/${a.token}`;
const linkConvite = () => `${location.origin}/c/${dados.personal.slug}`;
const primeiro = (nome) => nome.trim().split(/\s+/)[0];

async function carregar() {
  try {
    dados = await api('painel');
    travado = null;
  } catch (e) {
    if (e.status === 401) {
      dados = null;
      travado = null;
    } else if (e.status === 402) {
      dados = null;
      travado = e.dados;
    } else throw e;
  }
}

async function carregarPlanos() {
  try {
    planos = await api('assinatura');
  } catch { /* tenta de novo na próxima vez */ }
}

// ---------- Assinatura do app ----------

function abrirPlanos() {
  erro = '';
  folha = { tipo: 'planos' };
  desenhar();
  carregarPlanos().then(() => { if (folha?.tipo === 'planos') desenhar(); });
}

function folhaPlanos() {
  const a = dados.personal.assinatura;
  return [
    el('h2', {}, a.situacao === 'teste' ? 'Assine o Renova.AI' : 'Renove seu plano'),
    el('p', { class: 'suave' }, textoSituacao(a) + (a.situacao === 'teste' ? ' Assinando agora, os dias que faltam continuam valendo.' : '')),
    planos ? blocoPlanos(planos, desenhar, pixConfirmado) : el('p', { class: 'suave' }, 'Carregando planos…'),
  ];
}

// Quem tocou em "Assinar" na página de vendas vê os planos logo depois de criar a conta ou entrar.
function telaPlanoPedido() {
  if (!planos) carregarPlanos().then(() => { if (planoPedido && planos) desenhar(); });
  const teste = dados.personal.assinatura.situacao === 'teste';
  return [
    el('header', { class: 'cabeca' },
      el('img', { class: 'cabeca-icone', src: '/icones/icone-192.png', alt: '' }),
      el('p', { class: 'logo-texto' }, 'Renova', el('span', {}, '.AI'))
    ),
    folhaPlanos(),
    el('button', { class: 'link', onclick: () => { planoPedido = false; desenhar(); } }, teste ? 'Agora não, quero testar grátis primeiro' : 'Ir para o painel'),
  ];
}

// Pix aprovado com a tela aberta: fecha a janela de planos e recarrega o painel já liberado.
async function pixConfirmado(r) {
  registrarConversao('assinatura');
  msgPagamento = r;
  planoPedido = false;
  folha = null;
  await carregar();
  desenhar();
}

// Aviso no Início durante o teste e nos últimos dias do plano.
function avisoPlano() {
  const a = dados.personal.assinatura;
  const fimDoPlano = a.situacao === 'ativa' && a.diasRestantes <= 5;
  if (a.situacao !== 'teste' && !fimDoPlano) return null;
  const t = planos?.planos;
  const precos = t ? `${reais(t.mensal.cartao)}/mês ou ${reais(t.anual.cartao)}/ano${t.descontoPix ? `, com ${t.descontoPix}% de desconto no Pix` : ''}.` : '';
  return el('div', { class: 'cartao plano-aviso' },
    el('div', { class: 'linha entre' },
      el('h3', {}, fimDoPlano ? 'Seu plano está acabando' : 'Teste grátis'),
      el('span', { class: 'chip ' + (a.diasRestantes <= 2 ? 'forte' : 'lima') }, a.diasRestantes ? (a.diasRestantes === 1 ? '1 dia' : `${a.diasRestantes} dias`) : 'Hoje')
    ),
    el('p', { class: 'pequeno suave' }, fimDoPlano
      ? `Renove para não perder o acesso ao painel. ${precos}`
      : `Aproveite tudo do Renova.AI. Depois do teste: ${precos || 'planos mensal e anual.'}`),
    el('button', { class: 'botao menor', onclick: abrirPlanos }, fimDoPlano ? 'Renovar agora' : 'Ver planos')
  );
}

// Teste ou plano acabou: o painel fica travado, mas os alunos e o histórico continuam guardados.
function telaTravada() {
  const a = travado.assinatura;
  if (!planos) carregarPlanos().then(() => { if (travado) desenhar(); });
  const bloqueada = a.situacao === 'bloqueada';
  return [
    el('header', { class: 'cabeca' },
      el('img', { class: 'cabeca-icone', src: '/icones/icone-192.png', alt: '' }),
      el('p', { class: 'logo-texto' }, 'Renova', el('span', {}, '.AI'))
    ),
    avisoPagamento(msgPagamento),
    el('div', { class: 'coluna' },
      el('h1', {}, bloqueada ? 'Conta suspensa' : a.situacao === 'teste_encerrado' ? 'Seu teste grátis terminou' : 'Seu plano venceu'),
      el('p', { class: 'suave' }, bloqueada
        ? 'Fale com a gente pelo WhatsApp ou e-mail para entender o que houve.'
        : 'Seus alunos, mensalidades e histórico continuam guardados, e os links dos alunos seguem funcionando. Escolha um plano para voltar a usar o painel.')
    ),
    !bloqueada && (planos ? blocoPlanos(planos, desenhar, pixConfirmado) : el('p', { class: 'suave' }, 'Carregando planos…')),
    cartaoSuporte(planos && { nome: planos.nome, email: planos.email }, {
      titulo: bloqueada ? 'Falar com o suporte' : 'Dúvidas sobre o pagamento?',
      motivo: bloqueada ? 'minha conta está suspensa' : 'tenho uma dúvida sobre o pagamento da assinatura',
    }),
    cartaoExportar(),
    cartaoApagarConta(),
    el('button', { class: 'link', onclick: () => agir(async () => { await api('conta/sair', 'POST', {}); travado = null; dados = null; }) }, 'Sair da conta'),
  ];
}

// ---------- Termos e dados ----------

const linkTermos = (texto) => el('a', { href: '/termos', target: '_blank', rel: 'noopener' }, texto);
const linkPrivacidade = (texto) => el('a', { href: '/privacidade', target: '_blank', rel: 'noopener' }, texto);

// Quem tinha conta antes dos termos (ou de uma versão nova) aceita antes de usar o painel.
function telaTermos() {
  const caixa = el('input', { type: 'checkbox', name: 'aceite', required: true });
  return [
    el('div', { class: 'coluna', style: 'margin-top: 6vh' },
      el('div', { class: 'cabeca' }, el('img', { class: 'cabeca-icone', src: '/icones/icone-192.png', alt: '' }), el('p', { class: 'logo-texto', style: 'font-size: 18px' }, 'Renova', el('span', {}, '.AI'))),
      el('h1', {}, 'Termos de uso e privacidade'),
      el('p', { class: 'suave' }, 'Publicamos os Termos de uso e a Política de privacidade do Renova.AI. Eles explicam o que o app faz, como funcionam a assinatura e o cancelamento, e como cuidamos dos seus dados e dos dados dos seus alunos.')
    ),
    el('form', {
      class: 'coluna', style: 'gap: 14px',
      onsubmit: (e) => {
        e.preventDefault();
        agir(() => api('conta/termos', 'POST', { aceite: caixa.checked }));
      },
    },
      el('div', { class: 'dupla' },
        el('a', { class: 'botao claro menor', href: '/termos', target: '_blank', rel: 'noopener' }, 'Ler os termos'),
        el('a', { class: 'botao claro menor', href: '/privacidade', target: '_blank', rel: 'noopener' }, 'Ler a privacidade')
      ),
      el('label', { class: 'marca' }, caixa, el('span', { class: 'pequeno' }, 'Li e aceito os ', linkTermos('Termos de uso'), ' e a ', linkPrivacidade('Política de privacidade'), '.')),
      erro && el('p', { class: 'erro', role: 'alert' }, erro),
      el('button', { class: 'botao', type: 'submit' }, 'Continuar')
    ),
    el('button', { class: 'link', onclick: () => agir(async () => { await api('conta/sair', 'POST', {}); dados = null; }) }, 'Sair da conta'),
  ];
}

// Exportação dos dados: planilhas para abrir no Excel ou no Google Planilhas e uma cópia completa.
function cartaoExportar() {
  const baixar = (formato, texto) => el('a', { class: 'botao claro menor', href: '/api/conta/exportar?formato=' + formato, download: '' }, texto);
  return el('div', { class: 'cartao' },
    el('h3', {}, 'Seus dados'),
    el('p', { class: 'pequeno suave' }, 'Baixe uma cópia quando quiser: para o contador, para guardar ou para levar para outro sistema.'),
    el('div', { class: 'coluna', style: 'gap: 8px' },
      baixar('alunos', 'Planilha de alunos'),
      baixar('pagamentos', 'Planilha de pagamentos'),
      baixar('completo', 'Cópia completa (todos os dados)')
    ),
    el('p', { class: 'pequeno suave' }, 'As planilhas abrem no Excel e no Google Planilhas. A cópia completa traz tudo, incluindo anamneses e propostas.')
  );
}

// Apagar a conta: o personal confirma com a senha; a renovação automática é cancelada antes.
const MOTIVOS_EXCLUSAO = ['Não estou mais usando', 'Achei caro', 'Faltou alguma função', 'Vou usar outro app', 'Outro motivo'];
function cartaoApagarConta() {
  if (!apagarAberto) {
    return el('div', { class: 'cartao' },
      el('h3', {}, 'Apagar conta'),
      el('p', { class: 'pequeno suave' }, 'Apaga sua conta e os dados dos seus alunos de vez. Antes, se quiser, baixe uma cópia em "Seus dados".'),
      el('button', { class: 'link', style: 'align-self: flex-start; color: var(--coral-texto)', onclick: () => { apagarAberto = true; erro = ''; desenhar(); } }, 'Quero apagar minha conta')
    );
  }
  const motivo = el('select', { id: 'motivoExclusao', name: 'motivo' },
    el('option', { value: '' }, 'Prefiro não dizer'),
    MOTIVOS_EXCLUSAO.map((m) => el('option', { value: m }, m))
  );
  return el('form', {
    class: 'cartao coluna', style: 'gap: 12px; border: 1.5px solid var(--coral)',
    onsubmit: async (e) => {
      e.preventDefault();
      const f = e.target;
      erro = '';
      try {
        await api('conta/excluir', 'POST', { senha: f.senha.value, motivo: motivo.value || null, detalhe: f.detalhe.value, confirmo: f.confirmo.checked });
        apagarAberto = false;
        contaApagada = true;
        dados = null;
        travado = null;
        folha = null;
        modoConta = 'entrar';
      } catch (err) {
        erro = err.message;
      }
      desenhar();
    },
  },
    el('h3', {}, 'Apagar minha conta'),
    el('ul', { class: 'pequeno', style: 'margin: 0; padding-left: 18px' },
      el('li', {}, 'Seus alunos, mensalidades, anamneses, propostas e agenda são apagados e não dá para recuperar.'),
      el('li', {}, 'Os links dos seus alunos param de funcionar.'),
      el('li', {}, 'Não dá para desfazer. As cópias de segurança do Renova.AI são do sistema inteiro, para proteger contra falhas, e não servem para recuperar uma conta apagada.'),
      el('li', {}, 'Se você tem renovação automática no cartão, ela é cancelada. O tempo já pago não é devolvido.')
    ),
    el('div', { class: 'campo' }, el('label', { for: 'motivoExclusao' }, 'Por que você está saindo? (opcional)'), motivo),
    campo('Quer contar mais? (opcional)', { id: 'detalheExclusao', name: 'detalhe', maxlength: '300', rows: '2' }, 'textarea'),
    campo('Sua senha', { id: 'senhaExclusao', name: 'senha', type: 'password', required: true, autocomplete: 'current-password' }),
    el('label', { class: 'marca' }, el('input', { type: 'checkbox', name: 'confirmo', required: true }), el('span', { class: 'pequeno' }, 'Entendo que a exclusão é definitiva.')),
    erro && el('p', { class: 'erro', role: 'alert' }, erro),
    el('button', { class: 'botao', type: 'submit', style: 'background: var(--coral-texto); box-shadow: none' }, 'Apagar minha conta'),
    el('button', { class: 'link', type: 'button', onclick: () => { apagarAberto = false; erro = ''; desenhar(); } }, 'Cancelar')
  );
}

// Leva a tela até a mensagem de erro: a pessoa pode estar lá embaixo e achar que nada aconteceu.
function mostrarErro() {
  if (erro) document.querySelector('.erro[role="alert"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

// Todo erro novo fica à vista de quem está na tela: a tela rola até a mensagem; se ela não estiver desenhada
// em lugar nenhum, aparece um aviso no pé da tela. Chamado ao fim de cada desenho.
let erroAvisado = '';
function avisarErroNovo() {
  if (!erro) { erroAvisado = ''; return; }
  if (erro === erroAvisado) return;
  erroAvisado = erro;
  requestAnimationFrame(() => {
    const alvo = document.querySelector('.erro[role="alert"]');
    if (alvo) alvo.scrollIntoView({ block: 'center', behavior: 'smooth' });
    else avisoFlutuante(erro);
  });
}

async function agir(funcao) {
  erro = '';
  try {
    await funcao();
    await carregar();
  } catch (e) {
    erro = e.message;
  }
  desenhar();
  mostrarErro();
}

// ---------- Celular e novidades ----------

const campoCelular = (valor, dica = 'Para a gente te ajudar pelo WhatsApp quando precisar.') => {
  const caixa = campo('Seu celular (opcional)', { id: 'celular', name: 'celular', type: 'tel', inputmode: 'tel', autocomplete: 'tel-national', placeholder: '(62) 900000000', value: formatarWhats(valor) }, 'input', dica);
  mascararWhats(caixa.querySelector('input'));
  return caixa;
};
const marcaNovidades = (marcada) => el('label', { class: 'marca' },
  el('input', { type: 'checkbox', name: 'novidades', checked: !!marcada }),
  el('span', { class: 'pequeno' }, 'Quero receber novidades e ofertas do Renova.AI por WhatsApp ou e-mail. (opcional)'));

// Contas criadas antes deste campo: o app pede uma vez. Depois disso, fica só na aba Conta.
function cartaoPedirCelular() {
  if (!dados.personal.pedirCelular) return null;
  return el('form', {
    class: 'cartao',
    onsubmit: (e) => {
      e.preventDefault();
      const f = e.target;
      agir(() => api('conta/contato', 'PUT', { celular: f.celular.value, novidades: f.novidades.checked }));
    },
  },
    el('h3', {}, 'Qual é o seu celular?'),
    campoCelular(''),
    marcaNovidades(dados.personal.novidades),
    el('button', { class: 'botao menor', type: 'submit' }, 'Salvar'),
    el('button', { class: 'link', type: 'button', style: 'align-self: center', onclick: () => agir(() => api('conta/contato', 'PUT', {})) }, 'Agora não')
  );
}

// Durante o teste: o que falta para o app começar a ajudar. Some quando os passos terminam ou o personal esconde.
const chavePassos = () => 'renova-passos-escondidos-' + dados.personal.slug;
function cartaoPassos() {
  const s = dados.passos;
  if (dados.personal.assinatura.situacao !== 'teste' || lerLocal(chavePassos(), false)) return null;
  const temAlunos = s.alunos >= s.meta;
  if (temAlunos && s.baixa) return null;
  const aConfirmar = dados.alunos.filter((a) => a.status === 'novo').length;
  const passo = (feito, titulo, texto, ...acoes) => el('li', { class: 'passo' + (feito ? ' feito' : '') },
    el('span', { class: 'passo-marca', 'aria-hidden': 'true' }, feito ? icone('check', { tamanho: 16, traco: 3 }) : null),
    el('div', { class: 'coluna', style: 'gap: 6px' },
      el('strong', {}, titulo, feito && el('span', { class: 'so-leitor' }, ' (feito)')),
      !feito && el('p', { class: 'pequeno suave' }, texto),
      !feito && acoes.length > 0 && el('div', { class: 'acoes' }, acoes)
    )
  );
  const copiarConvite = el('button', {
    class: 'botao menor', type: 'button',
    onclick: async () => { copiarConvite.textContent = (await copiar(linkConvite())) ? 'Link copiado' : 'Copie na aba Novos'; },
  }, 'Copiar convite');
  return el('div', { class: 'cartao' },
    el('div', { class: 'linha entre' }, el('h3', {}, 'Primeiros passos'), el('span', { class: 'chip lima' }, `${temAlunos + s.baixa} de 2`)),
    el('ol', { class: 'passo-lista' },
      passo(temAlunos, `Cadastre ${s.meta} alunos`, `Você tem ${s.alunos}. Mande o convite: o aluno se cadastra e você confirma na aba Novos. Ou cadastre você mesmo.`,
        aConfirmar > 0 && el('button', { class: 'botao menor', type: 'button', onclick: () => trocarAba('novos') }, aConfirmar === 1 ? 'Confirmar 1 cadastro' : `Confirmar ${aConfirmar} cadastros`),
        copiarConvite,
        el('button', { class: 'botao claro menor', type: 'button', onclick: () => abrirFormulario(null) }, 'Cadastrar aluno')),
      passo(s.baixa, 'Dê baixa no primeiro pagamento', 'Toque em "Marcar como pago" no aluno ou leia o comprovante do Pix.',
        s.alunos > 0 && el('button', { class: 'botao claro menor', type: 'button', onclick: () => irParaAlunos('todos') }, 'Ir para Alunos'))
    ),
    el('button', { class: 'link', type: 'button', style: 'align-self: center', onclick: () => { gravarLocal(chavePassos(), true); desenhar(); } }, 'Esconder')
  );
}

// ---------- Entrar / criar conta ----------

function telaConta() {
  const criando = modoConta === 'criar';
  const esqueci = modoConta === 'esqueci';
  const enviar = async (evento) => {
    evento.preventDefault();
    const f = evento.target;
    erro = '';
    contaExistente = false;
    contaDigitada = { email: f.email.value, ...(criando && { nome: f.nome.value, slug: f.slug.value, aceite: f.aceite.checked, celular: f.celular.value, novidades: f.novidades.checked }) };
    try {
      if (criando) {
        const r = await api('conta/criar', 'POST', { nome: f.nome.value, email: f.email.value, senha: f.senha.value, slug: f.slug.value, aceiteTermos: f.aceite.checked, celular: f.celular.value, novidades: f.novidades.checked });
        codigoNovo = r.codigo;
        aba = 'conta';
        registrarConversao('cadastro');
      } else if (esqueci) {
        const r = await api('conta/redefinir', 'POST', { email: f.email.value, codigo: f.codigo.value, senha: f.senha.value });
        codigoNovo = r.codigo;
      } else {
        await api('conta/entrar', 'POST', { email: f.email.value, senha: f.senha.value });
      }
      modoConta = 'entrar';
      contaDigitada = {};
      await carregar();
    } catch (e) {
      if (criando && e.dados?.contaExiste) {
        modoConta = 'entrar';
        contaExistente = true;
      } else erro = e.message;
    }
    desenhar();
    if (contaExistente) {
      scrollTo(0, 0);
      document.getElementById('senha')?.focus({ preventScroll: true });
    }
  };
  const mudar = (modo) => () => {
    contaDigitada = { ...contaDigitada, email: document.getElementById('email')?.value || '' };
    modoConta = modo;
    erro = '';
    contaExistente = false;
    desenhar();
  };

  // Só letras minúsculas sem acento, números e hífen, que é o que o endereço aceita.
  const limparLink = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').slice(0, 30);
  const previa = el('strong', { class: 'link-previa' });
  const slug = el('input', {
    id: 'slug', name: 'slug', type: 'text', required: true, minlength: '3', maxlength: '30',
    autocapitalize: 'none', autocomplete: 'off', spellcheck: 'false', placeholder: 'seunome', value: contaDigitada.slug || '',
    'aria-describedby': 'slug-ajuda',
  });
  const atualizarPrevia = () => { previa.textContent = slug.value || 'seunome'; };
  const nome = el('input', {
    id: 'nome', name: 'nome', type: 'text', required: true, autocomplete: 'name', value: contaDigitada.nome || '',
    oninput: (e) => {
      if (slug.dataset.editado) return;
      slug.value = limparLink(primeiro(e.target.value)).replace(/-/g, '');
      atualizarPrevia();
    },
  });
  if (contaDigitada.slug) slug.dataset.editado = '1';
  slug.addEventListener('input', () => {
    slug.dataset.editado = '1';
    slug.value = limparLink(slug.value);
    atualizarPrevia();
  });
  atualizarPrevia();

  const titulo = criando ? 'Criar conta de personal' : esqueci ? 'Criar uma senha nova' : 'Entrar no painel';
  const rotuloSenha = criando ? 'Crie uma senha (8 caracteres ou mais)' : esqueci ? 'Senha nova (8 caracteres ou mais)' : 'Senha';

  return [
    el('div', { class: 'coluna', style: 'margin-top: 6vh' },
      el('div', { class: 'cabeca' }, el('img', { class: 'cabeca-icone', src: '/icones/icone-192.png', alt: '' }), el('p', { class: 'logo-texto', style: 'font-size: 18px' }, 'Renova', el('span', {}, '.AI'))),
      el('h1', {}, titulo),
      criando && el('button', { class: 'link', onclick: mudar('entrar') }, 'Já usa o Renova.AI? Entrar'),
      contaExistente && el('p', { class: 'aviso', role: 'status' }, 'Você já tem conta com esse e-mail. Digite sua senha para entrar.'),
      contaApagada && el('p', { class: 'aviso' }, 'Sua conta e os dados dos seus alunos foram apagados.'),
      esqueci && el('p', { class: 'suave' }, 'Use o código de recuperação que você guardou ao criar a conta.')
    ),
    el('form', { class: 'coluna', style: 'gap: 14px', onsubmit: enviar },
      criando && el('div', { class: 'campo' }, el('label', { for: 'nome' }, 'Seu nome'), nome),
      campo('E-mail', { id: 'email', name: 'email', type: 'email', required: true, autocomplete: 'email', value: contaDigitada.email || '' }),
      criando && campoCelular(contaDigitada.celular, 'Para a gente te ajudar no começo, pelo WhatsApp.'),
      esqueci && campo('Código de recuperação', { id: 'codigo', name: 'codigo', type: 'text', required: true, autocapitalize: 'characters', autocomplete: 'off', placeholder: 'XXXX-XXXX-XXXX' }),
      campo(rotuloSenha, {
        id: 'senha', name: 'senha', type: 'password', required: true, minlength: '8',
        autocomplete: criando || esqueci ? 'new-password' : 'current-password',
      }),
      criando && el('div', { class: 'campo' },
        el('label', { for: 'slug' }, 'Escolha um nome para o seu link de convite'),
        el('p', { class: 'pequeno suave', id: 'slug-ajuda' }, 'É por esse link que seus alunos fazem o cadastro. Use algo curto, como o seu nome. Só letras, números e hífen.'),
        slug,
        el('p', { class: 'pequeno suave link-final' }, 'Seus alunos vão abrir:', el('br'), el('span', {}, location.host + '/c/'), previa)
      ),
      criando && el('label', { class: 'marca' },
        el('input', { type: 'checkbox', name: 'aceite', required: true, checked: !!contaDigitada.aceite }),
        el('span', { class: 'pequeno' }, 'Li e aceito os ',
          el('a', { href: '/termos', target: '_blank', rel: 'noopener' }, 'Termos de uso'), ' e a ',
          el('a', { href: '/privacidade', target: '_blank', rel: 'noopener' }, 'Política de privacidade'), '.')
      ),
      criando && marcaNovidades(contaDigitada.novidades),
      erro && el('p', { class: 'erro', role: 'alert' }, erro),
      el('button', { class: 'botao', type: 'submit' }, criando ? 'Criar conta' : esqueci ? 'Salvar senha nova' : 'Entrar')
    ),
    esqueci && el('div', { class: 'coluna', style: 'gap: 8px' },
      el('p', { class: 'pequeno suave' }, 'Não tem mais o código? Fale com a gente para recuperar o acesso.'),
      botoesSuporte(null, 'perdi a senha e o código de recuperação; o e-mail da minha conta é ...')
    ),
    !criando && !esqueci && el('button', { class: 'link', onclick: mudar('esqueci') }, 'Esqueci minha senha'),
    el('button', { class: 'link', onclick: mudar(criando || esqueci ? 'entrar' : 'criar') }, criando ? 'Já tenho conta' : esqueci ? 'Voltar para entrar' : 'Sou novo por aqui: criar conta'),
  ];
}

// Mostra o código de recuperação uma única vez, logo depois de ser gerado.
function telaCodigo() {
  const copiarBotao = el('button', {
    class: 'botao claro',
    onclick: async () => {
      copiarBotao.textContent = (await copiar(codigoNovo)) ? 'Código copiado' : 'Anote o código acima';
    },
  }, 'Copiar código');
  return [
    el('div', { class: 'coluna', style: 'margin-top: 6vh' },
      el('h1', {}, 'Guarde seu código de recuperação'),
      el('p', { class: 'suave' }, 'Se você esquecer a senha, é com este código que cria uma nova. Ele aparece só agora: anote ou salve em um lugar seguro.')
    ),
    el('div', { class: 'cartao escuro centro' },
      el('p', { style: "font-family: 'Space Grotesk', sans-serif; font-weight: 700; font-size: 26px; letter-spacing: 0.06em" }, codigoNovo)
    ),
    copiarBotao,
    el('button', {
      class: 'botao fim',
      onclick: () => {
        codigoNovo = '';
        desenhar();
      },
    }, 'Já guardei, continuar'),
  ];
}

// ---------- Aniversários ----------
// No dia, o aniversariante aparece em destaque no topo da tela Início o dia todo e numa faixa fina no topo
// das outras abas. Nada abre por cima nem bloqueia a tela: depois de mandar os parabéns (ou de minimizar),
// o cartão vira uma linha só, que continua lá até o dia acabar.

let estadoPush = null; // 'ativo' | 'inativo' | 'bloqueado' | 'instalar' | 'indisponivel' (notificações neste aparelho)
let msgPush = null; // { tipo: 'aviso' | 'erro', texto } do último ativar, desativar ou teste
let aniversarioAberto = false; // o personal tocou na linha para ver o cartão inteiro de novo

const lerLocal = (chave, padrao) => {
  try {
    return JSON.parse(localStorage.getItem(chave)) ?? padrao;
  } catch {
    return padrao;
  }
};
const gravarLocal = (chave, valor) => {
  try {
    localStorage.setItem(chave, JSON.stringify(valor));
  } catch { /* sem armazenamento: vale só até fechar */ }
};
// Olhinho: esconde os valores em dinheiro nas telas de consulta, como nos apps de banco.
// Regra: sempre fechado ao abrir o app e ao voltar para ele. Só o toque do personal mostra os valores.
// Ao dar baixa, editar ou enviar mensagem, o valor continua à vista.
let valoresOcultos = true;
const dinheiro = (centavos) => (valoresOcultos ? 'R$ ••••' : reais(centavos));

function botaoOlhinho(local) {
  return el('button', {
    class: 'icone-botao olhinho', type: 'button', 'data-local': local,
    'aria-label': valoresOcultos ? 'Mostrar valores em dinheiro' : 'Esconder valores em dinheiro',
    onclick: () => {
      valoresOcultos = !valoresOcultos;
      desenhar();
      document.querySelector(`.olhinho[data-local="${local}"]`)?.focus({ preventScroll: true });
    },
  }, icone(valoresOcultos ? 'olhoFechado' : 'olho'));
}

// Saiu do app (outro app, outra aba ou tela bloqueada): esconde de novo. Só redesenha onde não há nada sendo digitado;
// nas outras telas, os valores se escondem na próxima atualização.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'hidden' || valoresOcultos) return;
  valoresOcultos = true;
  if (dados && !codigoNovo && !planoPedido && ['inicio', 'alunos'].includes(aba) && (!folha || folha.tipo === 'aluno')) desenhar();
});

const chaveParabens = () => 'renova-parabens-' + dados.hoje;
const chaveMinimizado = () => 'renova-aniversario-min-' + dados.hoje;
const parabensEnviados = () => new Set(lerLocal(chaveParabens(), []));
const aniversariantes = () => aniversariantesDoDia(dados.alunos, dados.hoje);
const linkParabens = (a) => `https://wa.me/${a.whatsapp}?text=${encodeURIComponent(mensagemParabens(a.nome, P()))}`;

function marcarParabens(a) {
  const enviados = parabensEnviados();
  enviados.add(a.id);
  gravarLocal(chaveParabens(), [...enviados]);
  // Redesenha depois de o WhatsApp abrir, para não atrapalhar o toque.
  setTimeout(() => { if (!folha) desenhar(); }, 400);
}

const botaoParabens = (a, classe = 'botao lima menor', rotulo = 'Mandar parabéns') => el('a', {
  class: classe, href: linkParabens(a), target: '_blank', rel: 'noopener',
  'aria-label': `Mandar parabéns para ${a.nome} no WhatsApp`, onclick: () => marcarParabens(a),
}, rotulo);

// Linha fina: no topo das outras abas e no Início depois dos parabéns.
function linhaAniversario(lista, { aoTocar }) {
  const enviados = parabensEnviados();
  const faltam = lista.filter((a) => !enviados.has(a.id)).length;
  return el('button', { type: 'button', class: 'faixa-aniversario', onclick: aoTocar },
    el('span', { class: 'faixa-bolo', 'aria-hidden': 'true' }, '🎂'),
    el('span', { class: 'cresce' }, el('strong', {}, 'Hoje: '), `aniversário de ${juntarNomes(lista.map((a) => a.nome))}`),
    el('span', { class: 'faixa-acao' }, faltam ? 'Parabéns ›' : '✓ Enviado')
  );
}

function cartaoAniversario() {
  const lista = aniversariantes();
  if (!lista.length) return null;
  const enviados = parabensEnviados();
  const todosEnviados = lista.every((a) => enviados.has(a.id));
  if (!aniversarioAberto && (lerLocal(chaveMinimizado(), false) || todosEnviados)) {
    return linhaAniversario(lista, { aoTocar: () => { aniversarioAberto = true; gravarLocal(chaveMinimizado(), false); desenhar(); } });
  }
  return el('section', { class: 'cartao aniversario', 'aria-label': 'Aniversários de hoje' },
    el('div', { class: 'linha topo' },
      el('span', { class: 'aniversario-bolo', 'aria-hidden': 'true' }, '🎂'),
      el('div', { class: 'cresce coluna', style: 'gap: 2px' },
        el('p', { class: 'aniversario-rotulo' }, lista.length === 1 ? 'Aniversário hoje' : `${lista.length} aniversários hoje`),
        el('h3', {}, lista.length === 1 ? lista[0].nome : juntarNomes(lista.map((a) => a.nome)))
      )
    ),
    el('p', { class: 'pequeno' }, 'Um parabéns no dia faz o aluno se sentir lembrado. A mensagem já vai pronta no WhatsApp.'),
    // Um aniversariante: o botão ocupa a largura toda. Vários: uma linha para cada um.
    lista.length === 1 && (enviados.has(lista[0].id)
      ? el('div', { class: 'linha entre' },
          el('p', { class: 'pequeno', style: 'color: var(--marca-texto); font-weight: 600' }, '✓ Parabéns enviado'),
          botaoParabens(lista[0], 'link pequeno', 'Abrir de novo'))
      : botaoParabens(lista[0], 'botao lima menor')),
    lista.length > 1 && lista.map((a) => el('div', { class: 'linha entre aniversario-aluno' },
      el('div', { class: 'cresce' },
        el('p', { style: 'font-weight: 600' }, a.nome),
        enviados.has(a.id) && el('p', { class: 'pequeno', style: 'color: var(--marca-texto); font-weight: 600' }, '✓ Parabéns enviado')
      ),
      enviados.has(a.id)
        ? botaoParabens(a, 'link pequeno', 'Abrir de novo')
        : botaoParabens(a, 'botao lima menor aniversario-botao')
    )),
    el('button', {
      class: 'link pequeno', style: 'align-self: center; min-height: 32px; color: var(--suave)',
      onclick: () => { gravarLocal(chaveMinimizado(), true); aniversarioAberto = false; desenhar(); },
    }, todosEnviados ? 'Fechar' : 'Minimizar')
  );
}

// Nas outras abas: só a linha fina, que leva ao cartão no Início.
function faixaAniversario() {
  const lista = aniversariantes();
  if (!lista.length) return null;
  return linhaAniversario(lista, { aoTocar: () => { aniversarioAberto = true; gravarLocal(chaveMinimizado(), false); trocarAba('inicio'); } });
}

const quandoFaz = (faltam) => {
  if (faltam === 1) return 'amanhã';
  const d = new Date(Date.parse(dados.hoje + 'T12:00:00Z') + faltam * 864e5);
  return `${DIAS[d.getUTCDay()].toLowerCase()}, ${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

function cartaoProximosAniversarios() {
  const proximos = proximosAniversarios(dados.alunos, dados.hoje, 7);
  if (!proximos.length) return null;
  return el('div', { class: 'cartao', style: 'gap: 8px' },
    el('h3', {}, '🎂 Próximos aniversários'),
    proximos.slice(0, 5).map(({ aluno, faltam }) => el('div', { class: 'linha entre' },
      el('span', { class: 'cresce' }, aluno.nome),
      el('span', { class: 'pequeno suave' }, quandoFaz(faltam))
    )),
    proximos.length > 5 && el('p', { class: 'pequeno suave' }, `E mais ${proximos.length - 5} nos próximos 7 dias.`)
  );
}

async function acaoPush(funcao, sucesso) {
  msgPush = null;
  try {
    await funcao();
    msgPush = sucesso ? { tipo: 'aviso', texto: sucesso } : null;
  } catch (e) {
    msgPush = { tipo: 'erro', texto: e.message };
  }
  estadoPush = await estadoDoPush();
  desenhar();
}

// Convite discreto no Início para ligar as notificações (só quando já há aniversários cadastrados).
function cartaoAtivarPush() {
  if (estadoPush !== 'inativo' || !dados.alunos.some((a) => a.nascimento)) return null;
  if (Date.now() - lerLocal('renova-push-adiado', 0) < 30 * 864e5) return null;
  return el('div', { class: 'cartao', style: 'gap: 10px' },
    el('h3', {}, 'Aviso de aniversário no celular'),
    el('p', { class: 'pequeno suave' }, 'Receba uma notificação às 8h no dia do aniversário de cada aluno, com a mensagem de parabéns pronta.'),
    msgPush && el('p', { class: msgPush.tipo, role: 'alert' }, msgPush.texto),
    el('div', { class: 'dupla' },
      el('button', { class: 'botao menor', onclick: () => acaoPush(ativarPush, 'Pronto! O aviso chega neste celular no dia de cada aniversário.') }, 'Ativar'),
      el('button', { class: 'botao claro menor', onclick: () => { gravarLocal('renova-push-adiado', Date.now()); desenhar(); } }, 'Agora não')
    )
  );
}

// Aba Conta: o aviso de aniversário no app e no celular.
function cartaoAvisos() {
  const textoPush = {
    ativo: 'Ligadas neste aparelho. O aviso chega às 8h do dia do aniversário.',
    inativo: 'Desligadas neste aparelho.',
    bloqueado: 'Bloqueadas no navegador. Libere as notificações do Renova.AI nas configurações do celular e volte aqui.',
    instalar: 'No iPhone, as notificações só chegam com o Renova.AI na tela de início. Coloque o app na tela de início e ative por lá.',
    indisponivel: 'Este navegador não mostra notificações. No Android, use o Chrome; no iPhone, abra pelo app na tela de início.',
  }[estadoPush || 'indisponivel'];
  return el('div', { class: 'cartao', style: 'gap: 12px' },
    el('h3', {}, '🎂 Aviso de aniversário'),
    el('p', { class: 'pequeno suave' }, 'No dia do aniversário de um aluno, você fica sabendo de dois jeitos. O aniversário fica no cadastro de cada aluno, e o aluno também pode informar no link de cadastro.'),
    el('div', { class: 'coluna', style: 'gap: 4px' },
      el('p', { style: 'font-weight: 600' }, 'No app'),
      el('p', { class: 'pequeno suave' }, 'O aniversariante aparece em destaque no topo da tela Início o dia todo, com o botão de parabéns.')
    ),
    el('div', { class: 'coluna', style: 'gap: 8px' },
      el('p', { style: 'font-weight: 600' }, 'Notificação no celular'),
      el('p', { class: 'pequeno suave' }, textoPush),
      msgPush && el('p', { class: msgPush.tipo, role: 'alert' }, msgPush.texto),
      estadoPush === 'inativo' && el('button', { class: 'botao menor', onclick: () => acaoPush(ativarPush, 'Pronto! O aviso chega neste celular no dia de cada aniversário.') }, 'Ativar notificações'),
      estadoPush === 'ativo' && el('div', { class: 'dupla' },
        el('button', { class: 'botao claro menor', onclick: () => acaoPush(testarPush, 'Teste enviado. Ele chega em alguns segundos.') }, 'Enviar um teste'),
        el('button', { class: 'botao claro menor', onclick: () => acaoPush(desativarPush, 'Notificações desligadas neste aparelho.') }, 'Desligar')
      )
    )
  );
}

// ---------- Início: dashboard financeiro ----------

const variacao = (agora, antes) => {
  const dif = agora - antes;
  const sinal = dif > 0 ? '+' : dif < 0 ? '−' : '';
  const pct = antes > 0 && !valoresOcultos ? ` (${sinal}${Math.abs(Math.round((dif / antes) * 100))}%)` : '';
  return `${sinal}${dinheiro(Math.abs(dif))}${pct}`;
};

function irParaAlunos(novoFiltro, modalidade = 'todas') {
  filtro = novoFiltro;
  modalidadeVista = modalidade;
  busca = '';
  trocarAba('alunos');
}

// Atalho da tela Início para a agenda: quantos horários estão vagos agora.
function cartaoVagos() {
  const ag = dados.agenda;
  if (!ag && (dados.personal.usaAgenda === false || dados.personal.modalidades === 'online')) return null; // "Não uso agenda" ou só online
  if (!ag) {
    return el('button', { class: 'numero', onclick: () => trocarAba('agenda') },
      el('span', { class: 'pequeno suave' }, 'Horários vagos'),
      el('strong', {}, 'Montar minha agenda'));
  }
  const proximos = livresDaSemana().slice(0, 4).map((h) => `${DIAS_CURTOS[h.dia]} ${rotuloHora(h.hora)}`).join(', ');
  const ocupacao = resumoOcupacao(ag, dados.personal.agenda);
  return el('button', { class: 'numero', onclick: () => trocarAba('agenda') },
    el('span', { class: 'pequeno suave' }, 'Horários vagos na semana'),
    el('strong', {}, String(ag.livres)),
    ocupacao.vagas > 0 && el('span', { class: 'pequeno suave' }, `Semana ${ocupacao.pct}% ocupada`),
    ag.livres > 0 && el('span', { class: 'pequeno suave' }, proximos + (ag.livres > 4 ? '…' : '')),
    (ag.semHorario.length > 0 || ag.conflitos.length > 0) && el('span', { class: 'pequeno', style: 'color: var(--coral-texto); font-weight: 600' },
      [ag.semHorario.length ? `${ag.semHorario.length} ${ag.semHorario.length === 1 ? 'aluno sem horário' : 'alunos sem horário'}` : null,
        ag.conflitos.length ? `${ag.conflitos.length} ${ag.conflitos.length === 1 ? 'horário com mais alunos que vagas' : 'horários com mais alunos que vagas'}` : null].filter(Boolean).join(' · '))
  );
}

// Presencial x online no mês visto: quanto entrou de cada um e quantos alunos ativos.
function cartaoPorModalidade(pm, i, ehAtual) {
  const linha = (mod) => {
    const g = pm[mod];
    const m = g.meses[i] || {};
    return el('button', {
      class: 'numero', type: 'button',
      onclick: () => irParaAlunos('todos', mod),
    },
      el('span', { class: 'pequeno suave' }, ROTULO_MODALIDADE[mod]),
      el('strong', {}, dinheiro(m.futuro ? m.previsto || 0 : m.recebido || 0)),
      el('span', { class: 'pequeno suave' }, ehAtual
        ? `${g.ativos} ${g.ativos === 1 ? 'ativo' : 'ativos'}${g.inadimplentes ? ` · ${g.inadimplentes} em atraso` : ''}`
        : `de ${dinheiro(m.previsto || 0)} previstos`)
    );
  };
  return el('div', {},
    el('p', { class: 'pequeno suave', style: 'margin: 0 0 6px' }, 'Recebido por modalidade'),
    el('div', { class: 'dupla' }, linha('presencial'), linha('online'))
  );
}

function abaInicio() {
  const f = dados.financeiro;
  const ultimo = f.meses.length - 1;
  if (mesVisto == null || mesVisto > ultimo) mesVisto = f.atual;
  const m = f.meses[mesVisto];
  const anterior = f.meses[mesVisto - 1];
  const ehAtual = mesVisto === f.atual;
  const nomeMes = m.rotulo.split(' ')[0];
  const pct = m.previsto ? Math.min(100, Math.round((m.recebidoDoMes / m.previsto) * 100)) : 0;
  const ativos = dados.alunos.filter((a) => a.status !== 'novo');
  const fila = ativos.filter(precisaLembrar);
  const vencemHoje = ativos.filter((a) => a.filtro === 'pendente' && a.dias === 0).length;
  const avisaram = ativos.filter((a) => a.abertas.some((x) => x.informado)).length;
  const mudarMes = (passo) => () => {
    mesVisto += passo;
    desenhar();
  };
  const bloco = (rotulo, valor, aoTocar) =>
    el(aoTocar ? 'button' : 'div', { class: 'numero', onclick: aoTocar }, el('span', { class: 'pequeno suave' }, rotulo), el('strong', {}, valor));

  let comparacao = null;
  if (anterior && !m.futuro) {
    const nomeAnterior = anterior.rotulo.split(' ')[0];
    comparacao = ehAtual
      ? `${maiuscula(nomeAnterior)} fechou em ${dinheiro(anterior.recebido)}.`
      : m.recebido === anterior.recebido
        ? `Mesmo valor de ${nomeAnterior}.`
        : `${variacao(m.recebido, anterior.recebido)} em relação a ${nomeAnterior}.`;
  }

  return [
    !dados.personal.modalidadesDecidida && ehAtual && cartaoModalidades(),
    !dados.personal.pixChave && el('p', { class: 'aviso' }, 'Cadastre sua chave Pix na aba Conta para os alunos conseguirem pagar pelo link.'),
    ehAtual && (f.alunos.inadimplentes > 0 || vencemHoje > 0 || avisaram > 0) && el('div', { class: 'cartao' },
      el('h3', {}, 'Verificar hoje'),
      el('p', { class: 'suave' }, [
        f.alunos.inadimplentes ? `${f.alunos.inadimplentes} ${f.alunos.inadimplentes === 1 ? 'aluno com mensalidade vencida' : 'alunos com mensalidade vencida'}` : null,
        vencemHoje ? `${vencemHoje} ${vencemHoje === 1 ? 'vence hoje' : 'vencem hoje'}` : null,
        avisaram ? `${avisaram} ${avisaram === 1 ? 'aluno avisou que pagou' : 'alunos avisaram que pagaram'}` : null,
      ].filter(Boolean).join(', ') + '. Confira se o pagamento entrou.'),
      el('div', { class: 'dupla' },
        el('button', { class: 'botao menor', onclick: () => irParaAlunos(f.alunos.inadimplentes && !avisaram ? 'atrasado' : avisaram ? 'todos' : 'pendente') }, 'Conferir'),
        el('button', { class: 'botao claro menor', disabled: !fila.length, onclick: () => abrirFila(fila) }, fila.length ? `Lembrar (${fila.length})` : 'Lembretes em dia')
      ),
      el('button', { class: 'botao claro menor', onclick: abrirLeitor }, icone('comprovante', { tamanho: 18 }), 'Ler comprovante')
    ),
    el('div', { class: 'linha entre mes-nav' },
      el('button', { class: 'icone-botao', 'aria-label': 'Mês anterior', disabled: mesVisto === 0, onclick: mudarMes(-1) }, '‹'),
      el('h2', { 'aria-live': 'polite' }, maiuscula(m.rotulo)),
      el('button', { class: 'icone-botao', 'aria-label': 'Próximo mês', disabled: mesVisto === ultimo, onclick: mudarMes(1) }, '›')
    ),
    m.futuro
      ? el('div', { class: 'cartao escuro' },
          el('div', { class: 'linha entre' }, el('p', { class: 'suave' }, `Previsto para ${nomeMes}`), botaoOlhinho('mes')),
          el('p', { class: 'grande' }, dinheiro(m.previsto)),
          el('p', { class: 'pequeno suave' }, m.pagas
            ? `${dinheiro(m.recebidoDoMes)} já recebidos adiantado, de ${m.pagas} ${m.pagas === 1 ? 'aluno' : 'alunos'}.`
            : 'Nenhum pagamento adiantado para este mês.'),
          el('p', { class: 'pequeno suave' }, 'Estimativa pelos alunos ativos de hoje.')
        )
      : el('div', { class: 'cartao escuro' },
          el('div', { class: 'linha entre' }, el('p', { class: 'suave' }, `Recebido em ${nomeMes}`), botaoOlhinho('mes')),
          el('p', { class: 'grande' }, dinheiro(m.recebido)),
          m.deOutrosMeses > 0 && el('p', { class: 'pequeno suave' }, 'Inclui ' + [
            m.deAnteriores ? `${dinheiro(m.deAnteriores)} de meses anteriores` : null,
            m.adiantado ? `${dinheiro(m.adiantado)} pagos adiantado` : null,
          ].filter(Boolean).join(' e ') + '.'),
          comparacao && el('p', { class: 'pequeno suave' }, comparacao)
        ),
    el('div', { class: 'cartao' },
      el('div', { class: 'linha entre' }, el('h3', {}, `${f.temPacote ? 'Mensalidades e pacotes' : 'Mensalidades'} de ${nomeMes}`), el('strong', {}, m.total ? `${pct}%` : '')),
      m.total
        ? [
            el('div', { class: 'barra', role: 'img', 'aria-label': `${pct}% do previsto já recebido` }, el('div', { style: `width: ${pct}%` })),
            el('p', { class: 'pequeno suave' }, `${m.pagas} de ${m.total} pagas · ${dinheiro(m.recebidoDoMes)} de ${dinheiro(m.previsto)} previstos`),
          ]
        : el('p', { class: 'suave' }, 'Nenhuma mensalidade neste mês.')
    ),
    f.porModalidade && cartaoPorModalidade(f.porModalidade, mesVisto, ehAtual),
    ehAtual && el('div', { class: 'dupla' },
      bloco('A vencer', dinheiro(f.aVencer), () => irParaAlunos('pendente')),
      bloco('Em atraso', dinheiro(f.emAtraso), () => irParaAlunos('atrasado'))
    ),
    ehAtual && el('div', { class: 'resumo' },
      bloco('Ativos', String(f.alunos.ativos), () => irParaAlunos('ativos')),
      bloco('Pausados', String(f.alunos.pausados), () => irParaAlunos('pausado')),
      bloco('Inadimplentes', String(f.alunos.inadimplentes), () => irParaAlunos('atrasado'))
    ),
    ehAtual && cartaoVagos(),
    ehAtual && cartaoProximosAniversarios(),
    ehAtual && cartaoAtivarPush(),
    ehAtual && f.alunos.inativos > 0 && el('p', { class: 'pequeno suave centro' }, `${f.alunos.inativos} ${f.alunos.inativos === 1 ? 'aluno inativo' : 'alunos inativos'}.`),
    ehAtual && !ativos.length && !cartaoPassos() && el('div', { class: 'cartao' },
      el('h3', {}, 'Comece cadastrando seus alunos'),
      el('p', { class: 'suave' }, 'Os números aparecem aqui assim que houver mensalidades.'),
      el('button', { class: 'botao menor', onclick: () => irParaAlunos('todos') }, 'Ir para Alunos')
    ),
    !ehAtual && el('button', { class: 'link', onclick: () => { mesVisto = f.atual; desenhar(); } }, 'Voltar para o mês atual'),
  ];
}

// ---------- Alunos e controle mensal ----------

const dataBR = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const paraCampoValor = (centavos) => (centavos ? (centavos / 100).toFixed(2).replace('.', ',') : '');
const whatsLocal = formatarWhats; // (62) 900000000

const FILTROS = [['todos', 'Todos'], ['pago', 'Pagos'], ['pendente', 'Pendentes'], ['atrasado', 'Atrasados'], ['pausado', 'Pausados']];
// Quem entra em cada filtro. "Pausados" é quem está em pausa hoje (mesmo com mensalidade antiga em aberto), e
// "Ativos" (atalho da tela Início) é quem está ativo e fora de pausa: assim o número do Início bate com a lista.
const noFiltro = (a, f) => (f === 'todos' ? true : f === 'pausado' ? a.status === 'ativo' && a.emPausa : f === 'ativos' ? a.status === 'ativo' && !a.emPausa : a.filtro === f);
const ORDEM = ['atrasado', 'pendente', 'pago', 'em_dia', 'pausado', 'inativo'];
const CHIP_MENSALIDADE = { pago: ['lima', 'Pago'], pendente: ['neutro', 'Pendente'], atrasado: ['forte', 'Atrasado'], pausado: ['vazio', 'Em pausa'], dispensado: ['vazio', 'Dispensada'], anterior: ['vazio', 'Anterior'] };

const aulasTxt = (n) => (n === 1 ? '1 aula' : `${n} aulas`);

function chipDoAluno(a) {
  if (a.modo === 'pacote' && !['inativo', 'novo'].includes(a.filtro) && !a.abertas.length) {
    if (a.pacoteInformado) return ['neutro', 'Disse que pagou'];
    if (a.saldo < 0) return ['forte', `Deve ${aulasTxt(-a.saldo)}`];
    if (a.saldo === 0) return ['neutro', 'Pacote acabou'];
    if (a.filtro === 'pausado') return ['vazio', 'Pausado'];
    return [a.saldo <= 2 ? 'neutro' : 'lima', a.saldo === 1 ? 'Resta 1 aula' : `Restam ${a.saldo} aulas`];
  }
  if (a.filtro === 'inativo') return ['vazio', 'Inativo'];
  if (a.filtro === 'pausado') return ['vazio', 'Pausado'];
  if (a.filtro === 'pago') return ['lima', 'Pago'];
  if (a.filtro === 'em_dia') return ['vazio', 'Em dia'];
  if (a.filtro === 'atrasado') {
    const n = a.abertas.filter((m) => m.situacao === 'atrasado').length;
    return ['forte', n > 1 ? `Atrasado · ${n} meses` : 'Atrasado'];
  }
  if (a.abertas[0]?.informado) return ['neutro', 'Disse que pagou'];
  if (a.dias === 0) return ['neutro', 'Vence hoje'];
  if (a.dias === 1) return ['neutro', 'Vence amanhã'];
  if (a.dias > 1 && a.dias <= 5) return ['neutro', `Vence em ${a.dias} dias`];
  return ['neutro', 'Pendente'];
}

const precisaLembrar = (a) => ['renova_hoje', 'renova_em', 'aguardando'].includes(a.situacao) && !a.lembradoHoje;

// A mensagem ao aluno continua leve: fala da jornada, nunca de atraso.
function textoLembrete(a) {
  const nome = primeiro(a.nome);
  // Nas mensagens de WhatsApp o nome vai sem ponto: "Renova.AI" vira link clicável para um site que não é o app.
  const assinatura = `\n\nMensagem automática do Renova AI para alunos de ${P()}`;
  if (a.emPausa || a.status === 'inativo') {
    return `Oi, ${nome}! Sua jornada de ${meses(a.meses)} com ${P()} está guardada. Quando quiser voltar, é só me chamar por aqui. Seu cartão continua neste link: ${linkAluno(a)}${assinatura}`;
  }
  const marco = a.proximoMarco ? ` e ganhe o selo ${a.proximoMarco}` : '';
  const jornada = a.meses > 0 ? `Você já tem ${meses(a.meses)} de treino com ${P()}.` : `Sua jornada com ${P()} está começando.`;
  if (a.modo === 'pacote') {
    const pacote = a.saldo > 0 ? `Restam ${aulasTxt(a.saldo)} no seu pacote.` : 'As aulas do seu pacote acabaram.';
    return `Oi, ${nome}! ${jornada} ${pacote} Veja seu cartão e renove o pacote: ${linkAluno(a)}${assinatura}`;
  }
  return `Oi, ${nome}! ${jornada} Veja seu cartão e desbloqueie ${a.nomeAlvo}${marco}: ${linkAluno(a)}${assinatura}`;
}

// Um toque marca como pago hoje, pelo valor previsto. Dá para desfazer logo em seguida.
function marcarPago(a, m) {
  return agirNaFolha(async () => {
    await api(`alunos/${a.id}/mensalidades/${m.mes}`, 'POST', { acao: 'pagar' });
    const mes = m.rotulo.split(' ')[0];
    const aviso = `Oi, ${primeiro(a.nome)}! ${maiuscula(mes)} está desbloqueado na sua trilha com ${P()}. Veja seu selo e compartilhe a conquista: ${linkAluno(a)}`;
    desfazer = {
      id: a.id,
      mes: m.mes,
      texto: `${maiuscula(mes)} de ${primeiro(a.nome)} marcado como pago.`,
      avisar: `https://wa.me/${a.whatsapp}?text=${encodeURIComponent(aviso)}`,
    };
  });
}

// Um toque registra uma aula dada hoje. Dá para desfazer logo em seguida.
function registrarAula(a) {
  return agirNaFolha(async () => {
    const { id } = await api(`alunos/${a.id}/aulas`, 'POST', {});
    const resta = a.saldo - 1;
    desfazer = {
      id: a.id,
      aula: id,
      texto: `Aula de ${primeiro(a.nome)} registrada. ${resta > 0 ? (resta === 1 ? 'Resta 1 aula.' : `Restam ${resta} aulas.`) : resta === 0 ? 'O pacote acabou.' : `Deve ${aulasTxt(-resta)}.`}`,
    };
  });
}

function abrirPacote(a, k = null) {
  if (folha?.id === a.id) return irPara('pacote', { k });
  folha = { tipo: 'pacote', id: a.id, mensalidades: null, k };
  desenhar();
}

function cartaoAluno(a) {
  const [classe, rotulo] = chipDoAluno(a);
  const m = a.abertas[0];
  return el('div', { class: 'cartao' },
    el('div', { class: 'linha entre topo' },
      el('div', {},
        el('h3', {}, a.nome),
        el('p', { class: 'pequeno suave' }, (separarModalidades() ? ROTULO_MODALIDADE[a.modalidade] + ' · ' : '') + (a.modo === 'pacote'
          ? `Pacote de ${aulasTxt(a.pacoteAulas)} · ${dinheiro(a.valor)}`
          : a.valor ? `${dinheiro(a.valor)} · vence dia ${a.diaVenc}` : 'Sem mensalidade definida'))
      ),
      el('span', { class: 'chip ' + classe }, rotulo)
    ),
    a.horarios?.length > 0 && el('p', { class: 'pequeno linha', style: 'gap: 6px' }, icone('relogio', { tamanho: 16 }), 'Treina ' + resumoHorarios(a.horarios)),
    ehAniversario(a.nascimento, dados.hoje) && a.status !== 'inativo' && el('div', { class: 'linha entre aniversario-linha' },
      el('span', { class: 'pequeno' }, '🎂 ', el('strong', {}, 'Aniversário hoje')),
      parabensEnviados().has(a.id) ? el('span', { class: 'pequeno', style: 'color: var(--marca-texto); font-weight: 600' }, '✓ Parabéns enviado') : botaoParabens(a, 'link pequeno', 'Mandar parabéns')
    ),
    a.anamnese?.alertas.length > 0 && el('p', { class: 'pequeno', style: 'color: #b4321f; font-weight: 600' }, '⚠ Atenção à saúde: veja a anamnese'),
    a.abertas.length > 1 && el('p', { class: 'pequeno' }, `${a.abertas.length} mensalidades em aberto: ${dinheiro(a.totalAberto)}`),
    a.pagoAte && el('p', { class: 'pequeno' }, `Pago adiantado até ${a.pagoAte}.`),
    m?.informado && el('p', { class: 'pequeno suave' }, 'O aluno avisou que pagou. Confira antes de marcar.'),
    m && el('button', { class: 'botao menor', onclick: () => marcarPago(a, m) }, `Marcar ${m.rotulo.split(' ')[0]} como pago`),
    a.modo === 'pacote' && a.pacoteInformado && el('p', { class: 'pequeno suave' }, 'O aluno avisou que pagou um pacote novo. Confira antes de registrar.'),
    a.modo === 'pacote' && a.status === 'ativo' && el('div', { class: 'dupla' },
      el('button', { class: 'botao menor', onclick: () => registrarAula(a) }, 'Registrar aula'),
      el('button', { class: a.saldo <= 0 || a.pacoteInformado ? 'botao lima menor' : 'botao claro menor', onclick: () => abrirPacote(a) }, 'Pacote pago')
    ),
    el('div', { class: 'dupla' },
      el('button', { class: 'botao claro menor', onclick: () => abrirAluno(a) }, icone('relogio', { tamanho: 18 }), 'Histórico'),
      a.emPausa
        ? el('button', { class: 'botao claro menor', onclick: () => abrirAluno(a) }, icone('pausa', { tamanho: 18 }), 'Ver pausa')
        : el('button', { class: 'botao claro menor', disabled: a.status === 'inativo', onclick: () => abrirAluno(a, { novaPausa: true }) }, icone('pausa', { tamanho: 18 }), 'Pausar')
    )
  );
}

// ---------- Ler comprovante ----------
// A imagem ou o PDF são lidos no próprio celular (public/comprovante/). O servidor recebe só os dados do pagamento.

async function opcoesDoLeitor() {
  if (!pagadores) pagadores = (await api('comprovantes').catch(() => ({ pagadores: [] }))).pagadores;
  const porId = new Map(dados.alunos.map((a) => [a.id, a]));
  // Meses quitados nesta leitura: com vários comprovantes de uma vez, o segundo do mesmo aluno não oferece o mês já pago.
  const quitados = new Set();
  const livre = (a, mes) => !quitados.has(`${a.id}|${mes}`);
  const somarMes = (mes, n) => {
    const [ano, m] = mes.split('-').map(Number);
    const d = new Date(Date.UTC(ano, m - 1 + n, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  };
  const NOMES_MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const rotuloDe = (mes) => `${maiuscula(NOMES_MES[Number(mes.slice(5)) - 1])} de ${mes.slice(0, 4)}`;
  return {
    alunos: dados.alunos
      .filter((a) => a.status === 'ativo' && a.valor > 0)
      .map((a) => ({
        id: a.id,
        nome: a.nome,
        mensalidade: a.valor / 100,
        tipoValor: a.modo === 'pacote' ? 'pacote' : 'mensalidade',
        descricaoValor: a.modo === 'pacote' ? `Pacote de ${aulasTxt(a.pacoteAulas)} · ${reais(a.valor)}` : `Mensalidade ${reais(a.valor)}`,
      })),
    pagadoresSalvos: pagadores,
    nomesDoPersonal: [dados.personal.nome, dados.personal.pixNome],
    // Meses que a baixa pode quitar: os em aberto (o mais antigo primeiro) e o próximo, adiantado.
    mesesPendentes: (aluno) => {
      const a = porId.get(aluno.id);
      if (!a) return [];
      if (a.modo === 'pacote') return [{ valor: 'pacote', rotulo: `Pacote de ${aulasTxt(a.pacoteAulas)}` }];
      const lista = a.abertas
        .filter((m) => livre(a, m.mes))
        .map((m) => ({ valor: m.mes, rotulo: maiuscula(m.rotulo) + (m.situacao === 'atrasado' ? ' (atrasada)' : '') }));
      if (a.mesSeguinte) {
        let mes = a.mesSeguinte.mes;
        while (!livre(a, mes)) mes = somarMes(mes, 1);
        lista.push({ valor: mes, rotulo: rotuloDe(mes) + ' (adiantado)' });
      }
      return lista;
    },
    verificarDuplicado: async (chave) => (await api('comprovantes/verificar', 'POST', { chave })).duplicado,
    onConfirmar: async (baixa) => {
      await api('comprovantes', 'POST', {
        alunoId: baixa.alunoId,
        mes: baixa.mesReferencia === 'pacote' ? null : baixa.mesReferencia,
        valor: Math.round(baixa.valor * 100),
        data: baixa.data,
        chave: baixa.chave,
        lembrarPagador: baixa.lembrarPagador?.nome || null,
      });
      if (baixa.mesReferencia && baixa.mesReferencia !== 'pacote') quitados.add(`${baixa.alunoId}|${baixa.mesReferencia}`);
      if (baixa.lembrarPagador) pagadores.push(baixa.lembrarPagador);
    },
    onFechar: async ({ registradas }) => {
      if (!registradas) return;
      try {
        await carregar();
        desenhar();
      } catch { /* mantém o que já está na tela */ }
    },
  };
}

async function abrirLeitor() {
  try {
    abrirLeitorComprovante(await opcoesDoLeitor());
  } catch (e) {
    erro = e.message;
    desenhar();
  }
}

// ---------- Presencial e online ----------
// Aluno online não tem horário de treino com o personal: fica fora da agenda. O resto vale igual.
const ROTULO_MODALIDADE = { presencial: 'Presencial', online: 'Online' };
const atendeOsDois = () => dados.personal.modalidades === 'ambos';
const temOnline = () => dados.alunos.some((a) => a.modalidade === 'online');
// A separação aparece quando o personal atende dos dois jeitos ou já tem aluno online.
const separarModalidades = () => atendeOsDois() || (temOnline() && dados.alunos.some((a) => a.modalidade === 'presencial'));
const OPCOES_ATENDIMENTO = [['presencial', 'Presencial'], ['online', 'Online'], ['ambos', 'Os dois']];

function escolherModalidades(valor) {
  return agir(async () => { await api('conta/modalidades', 'PUT', { modalidades: valor }); });
}

function cartaoModalidades({ titulo = 'Como você atende seus alunos?', explicar = true } = {}) {
  const atual = dados.personal.modalidadesDecidida ? dados.personal.modalidades : null;
  return el('div', { class: 'cartao' },
    el('h3', {}, titulo),
    explicar && el('p', { class: 'pequeno suave' }, 'Alunos online ficam separados dos presenciais e não entram na agenda de horários. Cobrança, pausas, pacotes, anamnese e a jornada valem para os dois.'),
    el('div', { class: 'opcoes tres' },
      OPCOES_ATENDIMENTO.map(([valor, rotulo]) => el('button', {
        class: 'opcao', type: 'button', 'aria-pressed': String(atual === valor),
        onclick: () => atual !== valor && escolherModalidades(valor),
      }, rotulo))
    ),
    atual === 'ambos' && el('p', { class: 'pequeno suave' }, 'No link de cadastro, o aluno diz se o treino é presencial ou online. Só o presencial escolhe horário.'),
    atual === 'online' && el('p', { class: 'pequeno suave' }, 'Seus alunos são todos online: o link de cadastro não pede horário.')
  );
}

function alunosFiltrados() {
  const termo = busca.trim().toLowerCase();
  return dados.alunos
    .filter((a) => a.status !== 'novo')
    .filter((a) => noFiltro(a, filtro))
    .filter((a) => modalidadeVista === 'todas' || a.modalidade === modalidadeVista)
    .filter((a) => !termo || a.nome.toLowerCase().includes(termo))
    .sort((x, y) => ORDEM.indexOf(x.filtro) - ORDEM.indexOf(y.filtro) || x.nome.localeCompare(y.nome));
}

function listaDeAlunos() {
  const lista = alunosFiltrados();
  if (!lista.length) return [el('p', { class: 'suave centro' }, busca ? 'Nenhum aluno com esse nome.' : 'Nenhum aluno nesta situação.')];
  return lista.map(cartaoAluno);
}

function abaAlunos() {
  const ativos = dados.alunos.filter((a) => a.status !== 'novo');
  const fila = ativos.filter(precisaLembrar);
  const atrasados = ativos.filter((a) => a.filtro === 'atrasado').length;
  const vencemHoje = ativos.filter((a) => a.filtro === 'pendente' && a.dias === 0).length;
  const r = dados.resumo;
  const lista = el('div', { class: 'coluna', id: 'lista' }, ativos.length ? listaDeAlunos() : null);
  const numero = (rotulo, valor) => el('div', { class: 'numero' }, el('span', { class: 'pequeno suave' }, rotulo), el('strong', {}, dinheiro(valor)));

  return [
    !dados.personal.pixChave && el('p', { class: 'aviso' }, 'Cadastre sua chave Pix na aba Conta para os alunos conseguirem pagar pelo link.'),
    desfazer && el('div', { class: 'aviso coluna' },
      el('span', {}, desfazer.texto),
      desfazer.avisar && el('a', { class: 'botao menor', href: desfazer.avisar, target: '_blank', rel: 'noopener' }, 'Avisar o aluno e enviar a conquista'),
      el('button', {
        class: 'link',
        onclick: () => {
          const ultimo = desfazer;
          desfazer = null;
          agir(() => (ultimo.aula
            ? api(`alunos/${ultimo.id}/aulas/${ultimo.aula}`, 'DELETE')
            : api(`alunos/${ultimo.id}/mensalidades/${ultimo.mes}`, 'POST', { acao: 'reabrir' })));
        },
      }, 'Desfazer')
    ),
    (atrasados > 0 || vencemHoje > 0) && el('div', { class: 'cartao escuro' },
      el('h3', {}, 'Verificar hoje'),
      el('p', { class: 'suave' }, [
        atrasados ? `${atrasados} ${atrasados === 1 ? 'aluno com mensalidade vencida' : 'alunos com mensalidade vencida'}` : null,
        vencemHoje ? `${vencemHoje} ${vencemHoje === 1 ? 'vence hoje' : 'vencem hoje'}` : null,
      ].filter(Boolean).join(' e ') + '. Confira se o pagamento entrou.'),
      atrasados > 0 && filtro !== 'atrasado' && el('button', { class: 'botao lima menor', onclick: () => { filtro = 'atrasado'; desenhar(); document.getElementById('lista')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); } }, 'Ver atrasados')
    ),
    el('div', { class: 'resumo', 'aria-label': 'Resumo de ' + dados.mesAtual },
      numero('Recebido em ' + dados.mesAtual.split(' ')[0], r.recebido),
      numero('Pendente', r.pendente),
      numero('Atrasado', r.atrasado)
    ),
    ativos.length > 0 && el('button', { class: 'botao', onclick: abrirLeitor }, icone('comprovante', { tamanho: 20 }), 'Ler comprovante'),
    el('div', { class: 'dupla' },
      el('button', { class: 'botao menor', disabled: !fila.length, onclick: () => abrirFila(fila) }, fila.length ? `Lembrar (${fila.length})` : 'Lembretes em dia'),
      el('button', { class: 'botao claro menor', onclick: () => abrirFormulario(null) }, 'Novo aluno')
    ),
    !ativos.length && el('div', { class: 'cartao' },
      el('h3', {}, 'Nenhum aluno ainda'),
      el('p', { class: 'suave' }, 'Cadastre você mesmo em "Novo aluno" ou envie o link de convite da aba Novos para o aluno se cadastrar sozinho.')
    ),
    ativos.length > 0 && el('div', { class: 'campo' },
      el('label', { for: 'busca' }, 'Buscar aluno'),
      el('input', {
        id: 'busca', type: 'search', placeholder: 'Nome do aluno', value: busca,
        oninput: (e) => {
          busca = e.target.value;
          lista.replaceChildren(...listaDeAlunos());
        },
      })
    ),
    ativos.length > 0 && separarModalidades() && el('div', { class: 'opcoes tres', role: 'group', 'aria-label': 'Presencial ou online' },
      [['todas', 'Todos'], ['presencial', 'Presencial'], ['online', 'Online']].map(([id, rotulo]) => el('button', {
        class: 'opcao', type: 'button', 'aria-pressed': String(modalidadeVista === id),
        onclick: () => { modalidadeVista = id; desenhar(); },
      }, `${rotulo} ${id === 'todas' ? ativos.length : ativos.filter((a) => a.modalidade === id).length}`))
    ),
    ativos.length > 0 && el('div', { class: 'filtros', role: 'group', 'aria-label': 'Filtrar alunos' },
      (filtro === 'ativos' ? [['ativos', 'Ativos'], ...FILTROS] : FILTROS).map(([id, rotulo]) => {
        const doGrupo = ativos.filter((a) => modalidadeVista === 'todas' || a.modalidade === modalidadeVista);
        const n = doGrupo.filter((a) => noFiltro(a, id)).length;
        return el('button', { class: 'filtro', 'aria-pressed': String(filtro === id), onclick: () => { filtro = id; desenhar(); } }, `${rotulo} ${n}`);
      })
    ),
    lista,
  ];
}

// ---------- Fila de lembretes ----------

function abrirFila(lista) {
  folha = { tipo: 'fila', lista, i: 0, texto: textoLembrete(lista[0]), ocupado: false, aviso: '' };
  desenhar();
}

function folhaFila() {
  const f = folha;
  const a = f.lista[f.i];
  if (!a) {
    return [
      el('h2', {}, 'Tudo enviado'),
      el('p', { class: 'suave' }, 'Cada aluno recebeu a mensagem com o link pessoal.'),
      el('button', { class: 'botao', onclick: fecharFolha }, 'Fechar'),
    ];
  }
  const area = el('textarea', { id: 'msg', value: f.texto, oninput: (e) => (f.texto = e.target.value) });
  const proximo = () => {
    f.i++;
    f.aviso = '';
    if (f.lista[f.i]) f.texto = textoLembrete(f.lista[f.i]);
    desenhar();
  };
  return [
    el('div', {},
      el('p', { class: 'pequeno suave' }, f.lista.length > 1 ? `${f.i + 1} de ${f.lista.length}` : 'Mensagem'),
      el('h2', {}, 'Para ' + a.nome)
    ),
    el('div', { class: 'campo' }, el('label', { for: 'msg' }, 'Você pode editar antes de enviar'), area),
    el('button', {
      class: 'botao claro menor',
      disabled: f.ocupado,
      onclick: async () => {
        f.ocupado = true;
        f.aviso = '';
        desenhar();
        try {
          const r = await api('ia/lembrete', 'POST', { alunoId: a.id });
          f.texto = `${r.texto}\n\n${linkAluno(a)}`;
        } catch (e) {
          f.aviso = e.message;
        }
        f.ocupado = false;
        desenhar();
      },
    }, f.ocupado ? 'Escrevendo…' : 'Reescrever com IA'),
    f.aviso && el('p', { class: 'erro', role: 'alert' }, f.aviso),
    el('a', {
      class: 'botao', href: `https://wa.me/${a.whatsapp}?text=${encodeURIComponent(f.texto)}`, target: '_blank', rel: 'noopener',
      onclick: (ev) => {
        // Usa o texto que estiver na caixa neste momento.
        ev.currentTarget.href = `https://wa.me/${a.whatsapp}?text=${encodeURIComponent(area.value)}`;
        api(`alunos/${a.id}/lembrado`, 'POST', {}).catch(() => {});
        a.lembradoHoje = true;
        setTimeout(proximo, 400);
      },
    }, 'Enviar pelo WhatsApp'),
    el('div', { class: 'linha entre' },
      f.lista.length > 1 ? el('button', { class: 'link', onclick: proximo }, 'Pular') : el('span'),
      el('button', { class: 'link', onclick: fecharFolha }, 'Fechar')
    ),
  ];
}

async function fecharFolha() {
  if (!folha) return;
  folha = null;
  erro = '';
  desenhar();
  try {
    await carregar();
    if (!folha) desenhar();
  } catch { /* mantém o que já está na tela */ }
}

// A janela entra no histórico do navegador: o gesto de voltar (iPhone) e o botão voltar (Android) fecham a janela
// em vez de sair do painel.
let folhaNoHistorico = false;
let tipoAnterior = null;
function sincronizarHistorico() {
  if (folha && !folhaNoHistorico) {
    history.pushState({ folha: true }, '');
    folhaNoHistorico = true;
  } else if (!folha && folhaNoHistorico) {
    folhaNoHistorico = false;
    if (history.state?.folha) history.back();
  }
}
window.addEventListener('popstate', () => {
  if (!folhaNoHistorico) return;
  folhaNoHistorico = false;
  fecharFolha();
});

// Arrastar a janela para baixo fecha; tocar fora dela também.
function janelaDeslizante(conteudo) {
  const entrando = !folhaNoHistorico; // só anima na abertura, não a cada atualização
  const janela = el('div', { class: 'folha' + (entrando ? ' entrando' : ''), role: 'dialog', 'aria-modal': 'true' }, conteudo);
  const fundo = el('div', { class: 'folha-fundo' + (entrando ? ' entrando' : ''), onclick: (e) => { if (e.target === fundo) fecharAnimado(); } }, janela);
  let inicioY = null;
  let deslocamento = 0;
  let instante = 0;
  function fecharAnimado() {
    janela.style.transition = 'transform 0.22s ease-in';
    janela.style.transform = 'translateY(105%)';
    fundo.style.transition = 'opacity 0.22s ease-in';
    fundo.style.opacity = '0';
    setTimeout(fecharFolha, 200);
  }
  janela.addEventListener('touchstart', (e) => {
    if (e.target.closest('input, textarea, select')) return;
    const naAlca = e.touches[0].clientY - janela.getBoundingClientRect().top < 48;
    if (janela.scrollTop > 0 && !naAlca) return;
    inicioY = e.touches[0].clientY;
    deslocamento = 0;
    instante = Date.now();
    janela.style.transition = 'none';
  }, { passive: true });
  janela.addEventListener('touchmove', (e) => {
    if (inicioY == null) return;
    deslocamento = Math.max(0, e.touches[0].clientY - inicioY);
    if (deslocamento > 0) {
      e.preventDefault();
      janela.style.transform = `translateY(${deslocamento}px)`;
      fundo.style.opacity = String(Math.max(0.3, 1 - deslocamento / 500));
    }
  }, { passive: false });
  const soltar = () => {
    if (inicioY == null) return;
    inicioY = null;
    const rapido = deslocamento > 40 && deslocamento / Math.max(1, Date.now() - instante) > 0.6;
    if (deslocamento > 120 || rapido) return fecharAnimado();
    janela.style.transition = 'transform 0.2s ease-out';
    janela.style.transform = '';
    fundo.style.opacity = '';
  };
  janela.addEventListener('touchend', soltar);
  janela.addEventListener('touchcancel', soltar);
  return fundo;
}

// ---------- Aluno: histórico, pagamento, cadastro e pausas ----------

// Executa uma ação e atualiza a lista e a janela aberta do aluno.
async function agirNaFolha(funcao) {
  erro = '';
  desfazer = null;
  try {
    await funcao();
    await carregar();
    if (folha && folha.id) {
      const a = dados.alunos.find((x) => x.id === folha.id);
      if (!a) folha = null;
      else {
        const h = await api(`alunos/${a.id}/mensalidades`);
        folha.mensalidades = h.mensalidades;
        folha.pacotes = h.pacotes;
        folha.aulas = h.aulas;
        folha.anamnese = h.anamnese;
      }
    }
  } catch (e) {
    erro = e.message;
  }
  desenhar();
  mostrarErro();
}

const alunoDaFolha = () => dados.alunos.find((x) => x.id === folha.id);
const irPara = (tipo, extra = {}) => { erro = ''; folha = { ...folha, aviso: null, ...extra, tipo }; desenhar(); };

async function abrirAluno(a, extra = {}) {
  folha = { tipo: 'aluno', id: a.id, mensalidades: null, ...extra };
  desenhar();
  await agirNaFolha(async () => {});
}

function linhaMensalidade(a, m) {
  const [classe, rotulo] = CHIP_MENSALIDADE[m.situacao];
  const detalhe = {
    pago: `Recebido em ${dataBR(m.recebidoEm)} · ${dinheiro(m.valorRecebido || 0)}${m.adiantado ? ' · adiantado' : ''}`,
    pendente: `Vence em ${dataBR(m.vencimento)} · ${dinheiro(m.valor || 0)}`,
    atrasado: `Venceu em ${dataBR(m.vencimento)} · ${dinheiro(m.valor || 0)}`,
    pausado: 'Aluno em pausa neste vencimento',
    dispensado: 'Não será cobrada',
    anterior: 'Mês de treino anterior ao controle pelo app',
  }[m.situacao];
  const aberta = m.situacao === 'pendente' || m.situacao === 'atrasado';
  return el('div', { class: 'mensalidade' },
    el('div', { class: 'linha entre topo' },
      el('div', {}, el('h3', {}, maiuscula(m.rotulo)), el('p', { class: 'pequeno suave' }, detalhe + (m.informado ? ' · aluno avisou que pagou' : ''))),
      el('span', { class: 'chip ' + classe }, rotulo)
    ),
    el('div', { class: 'linha' },
      aberta && el('button', { class: 'botao menor', style: 'width: auto; padding: 0 20px', onclick: () => marcarPago(a, m) }, 'Pago'),
      el('button', { class: 'link pequeno', onclick: () => irPara('pagar', { m }) }, aberta ? 'Outra data ou valor' : m.situacao === 'pago' ? 'Corrigir' : m.situacao === 'anterior' ? 'Informar se foi pago ou não' : 'Alterar')
    )
  );
}

function linhaPausa(a, p) {
  const aberta = !p.fim || p.fim >= dados.hoje;
  return el('div', { class: 'mensalidade pausa' },
    el('div', { class: 'linha entre topo' },
      el('div', {},
        el('h3', {}, `Pausa: ${dataBR(p.inicio)} ${p.fim ? 'até ' + dataBR(p.fim) : 'em diante'}`),
        el('p', { class: 'pequeno suave' }, p.cobrar ? 'Mensalidade mantida durante a pausa' : 'Sem mensalidade durante a pausa')
      ),
      el('span', { class: 'chip vazio' }, aberta && p.inicio <= dados.hoje ? 'Em pausa' : aberta ? 'Agendada' : 'Encerrada')
    ),
    el('div', { class: 'linha' },
      aberta && p.inicio <= dados.hoje && el('button', {
        class: 'link pequeno',
        onclick: () => agirNaFolha(() => api(`alunos/${a.id}/pausas/${p.id}`, 'PUT', { inicio: p.inicio, fim: dados.hoje, cobrar: p.cobrar })),
      }, 'Encerrar hoje'),
      el('button', { class: 'link pequeno', onclick: () => agirNaFolha(() => api(`alunos/${a.id}/pausas/${p.id}`, 'DELETE')) }, 'Apagar pausa')
    )
  );
}

function formularioPausa(a) {
  const inicio = el('input', { id: 'pInicio', type: 'date', required: true, value: dados.hoje });
  const fim = el('input', { id: 'pFim', type: 'date' });
  const cobrar = el('input', { type: 'checkbox' });
  return el('form', {
    class: 'cartao',
    onsubmit: (e) => {
      e.preventDefault();
      agirNaFolha(async () => {
        await api(`alunos/${a.id}/pausas`, 'POST', { inicio: inicio.value, fim: fim.value || null, cobrar: cobrar.checked });
        folha.novaPausa = false;
      });
    },
  },
    el('h3', {}, 'Nova pausa'),
    el('div', { class: 'dupla' },
      el('div', { class: 'campo' }, el('label', { for: 'pInicio' }, 'Início'), inicio),
      el('div', { class: 'campo' }, el('label', { for: 'pFim' }, 'Término (opcional)'), fim)
    ),
    el('p', { class: 'pequeno suave' }, 'Sem término, a pausa vale até você encerrar. Mensalidade que vence durante a pausa não é cobrada, a menos que você marque a opção abaixo.'
    ),
    el('label', { class: 'marca' }, cobrar, el('span', {}, 'Manter a mensalidade durante a pausa')),
    el('div', { class: 'dupla' },
      el('button', { class: 'botao menor', type: 'submit' }, 'Registrar'),
      el('button', { class: 'botao claro menor', type: 'button', onclick: () => irPara('aluno', { novaPausa: false }) }, 'Cancelar')
    )
  );
}

// Anamnese do autocadastro: alertas de saúde em destaque, resumo e as respostas completas.
function blocoAnamnese(a) {
  const an = a.anamnese;
  if (!an) return el('p', { class: 'pequeno suave' }, 'Sem anamnese: o aluno não se cadastrou pelo link de convite.');
  const completa = folha.anamnese;
  return el('div', { class: 'coluna', style: 'gap: 10px' },
    an.alertas.length > 0 && el('div', { class: 'cartao alerta-saude' },
      el('h3', {}, 'Atenção à saúde'),
      el('ul', { class: 'pequeno', style: 'margin: 0; padding-left: 18px' }, an.alertas.map((t) => el('li', {}, t)))
    ),
    el('div', { class: 'cartao' },
      el('h3', {}, 'Sobre o aluno'),
      an.resumo && el('p', { class: 'pequeno' }, an.resumo),
      !an.saude && el('p', { class: 'pequeno suave' }, an.saudeRetiradaEm
        ? `Retirou a autorização de saúde em ${dataBR(an.saudeRetiradaEm.slice(0, 10))}; as respostas de saúde foram apagadas.`
        : 'Preferiu não responder sobre saúde.'),
      completa && el('details', {},
        el('summary', { class: 'pequeno', style: 'cursor: pointer; font-weight: 600' }, 'Ver todas as respostas'),
        completa.etapas.map((e) => el('div', { style: 'margin-top: 10px' },
          el('p', { class: 'pequeno', style: 'font-weight: 600' }, e.etapa),
          e.itens.map((i) => el('p', { class: 'pequeno' }, el('span', { class: 'suave' }, i.pergunta + ' '), i.resposta))
        )),
        el('p', { class: 'pequeno suave', style: 'margin-top: 10px' }, `Respondida em ${dataBR(completa.respondidaEm.slice(0, 10))}.`)
      ),
      an.saude && el('div', { class: 'linha entre', style: 'margin-top: 6px' },
        el('p', { class: 'pequeno suave cresce' }, `Autorizou guardar os dados de saúde em ${dataBR((an.consentimentoSaudeEm || an.respondidaEm).slice(0, 10))}.`),
        el('button', {
          class: 'link pequeno',
          onclick: () => {
            if (confirm(`${primeiro(a.nome)} retirou a autorização? As respostas de saúde serão apagadas e não dá para desfazer.`)) {
              agirNaFolha(() => api(`alunos/${a.id}/saude`, 'DELETE'));
            }
          },
        }, 'Retirou a autorização')
      )
    )
  );
}

function folhaAluno() {
  const a = alunoDaFolha();
  const [classe, rotulo] = chipDoAluno(a);
  const trilha = `Oi, ${primeiro(a.nome)}! Este é o seu cartão no Renova AI, com sua trilha de treinos com ${P()}, seus selos e a imagem da sua conquista para compartilhar: ${linkAluno(a)}`;

  // Pausas, mensalidades, pacotes e aulas juntos, do mais recente para o mais antigo.
  const historico = [
    ...(folha.mensalidades || []).map((m) => ({ data: m.vencimento, no: () => linhaMensalidade(a, m) })),
    ...a.pausas.map((p) => ({ data: p.inicio, no: () => linhaPausa(a, p) })),
    ...(folha.pacotes || []).map((k) => ({ data: k.recebidoEm + 'z', no: () => linhaPacote(a, k) })), // no mesmo dia, o pacote vem antes das aulas
    ...(folha.aulas || []).map((u) => ({ data: u.data, no: () => linhaAula(a, u) })),
  ].sort((x, y) => (x.data < y.data ? 1 : -1));
  const ehPacote = a.modo === 'pacote';

  return [
    el('div', { class: 'linha entre topo' },
      el('div', {},
        el('h2', {}, a.nome),
        el('p', { class: 'pequeno suave' }, [`WhatsApp ${whatsLocal(a.whatsapp)}`, a.dataInicio ? `treina desde ${dataBR(a.dataInicio)}` : null, `${meses(a.meses)} de treino`,
          a.nascimento ? `aniversário ${rotuloNascimento(a.nascimento)}` : null].filter(Boolean).join(' · '))
      ),
      el('span', { class: 'chip ' + classe }, rotulo)
    ),
    erro && el('p', { class: 'erro', role: 'alert' }, erro),
    folha.aviso && el('p', { class: 'aviso', role: 'status' }, folha.aviso),
    ehAniversario(a.nascimento, dados.hoje) && a.status !== 'inativo' && el('div', { class: 'linha entre aniversario-linha' },
      el('span', {}, '🎂 ', el('strong', {}, 'Aniversário hoje!')),
      botaoParabens(a, parabensEnviados().has(a.id) ? 'botao claro menor' : 'botao lima menor', parabensEnviados().has(a.id) ? 'Abrir de novo' : 'Mandar parabéns')
    ),
    dados.agenda && a.status !== 'inativo' && a.modalidade === 'presencial' && el('div', { class: 'cartao' },
      el('div', { class: 'linha entre' },
        el('div', { class: 'cresce' },
          el('h3', {}, 'Horários'),
          el('p', { class: 'pequeno suave' }, a.horarios.length ? 'Treina ' + resumoHorarios(a.horarios) : 'Nenhum horário definido ainda.')
        ),
        el('button', { class: 'botao claro menor', style: 'width: auto; padding: 0 16px', onclick: () => abrirHorarios(a) }, a.horarios.length ? 'Trocar' : 'Definir')
      )
    ),
    blocoAnamnese(a),
    ehPacote && el('div', { class: 'cartao' },
      el('div', { class: 'linha entre' },
        el('span', { class: 'suave' }, `Pacote de ${aulasTxt(a.pacoteAulas)} · ${dinheiro(a.valor)}`),
        el('strong', {}, a.saldo < 0 ? `Deve ${aulasTxt(-a.saldo)}` : `Saldo: ${aulasTxt(a.saldo)}`)
      ),
      a.status === 'ativo' && el('div', { class: 'dupla' },
        el('button', { class: 'botao menor', onclick: () => registrarAula(a) }, 'Registrar aula hoje'),
        el('button', { class: 'botao claro menor', onclick: () => irPara('aula') }, 'Aula em outro dia')
      ),
      el('button', { class: 'botao claro menor', onclick: () => abrirPacote(a) }, 'Registrar pacote pago')
    ),
    el('div', { class: 'dupla' },
      el('button', { class: 'botao claro menor', onclick: () => irPara('form') }, 'Editar cadastro'),
      el('button', { class: 'botao claro menor', disabled: !!folha.novaPausa, onclick: () => irPara('aluno', { novaPausa: true }) }, 'Registrar pausa')
    ),
    el('div', { class: 'dupla' },
      el('button', { class: 'botao claro menor', disabled: a.status === 'inativo', onclick: () => abrirFila([a]) }, 'Enviar lembrete'),
      el('a', { class: 'botao claro menor', href: `https://wa.me/${a.whatsapp}?text=${encodeURIComponent(trilha)}`, target: '_blank', rel: 'noopener' }, 'Enviar link da trilha')
    ),
    el('button', { class: 'botao claro menor', onclick: () => abrirNovaProposta(a) }, 'Enviar proposta'),
    propostaDoAluno(a) && el('button', { class: 'link pequeno', style: 'align-self: flex-start; min-height: 32px', onclick: () => abrirProposta(propostaDoAluno(a)) },
      `Proposta aceita em ${dataBR(propostaDoAluno(a).aceite.em.slice(0, 10))}`),
    folha.novaPausa && formularioPausa(a),
    el('div', { class: 'linha entre' }, el('h3', {}, ehPacote ? 'Pacotes, aulas e pausas' : 'Mensalidades e pausas'), botaoOlhinho('aluno')),
    !folha.mensalidades && el('p', { class: 'suave' }, 'Carregando…'),
    folha.mensalidades && !historico.length && el('p', { class: 'suave' }, ehPacote ? 'Nada por aqui ainda. Registre o pacote pago e as aulas dadas.' : 'Nada por aqui ainda. A primeira mensalidade aparece no mês em que o controle começa.'),
    folha.mensalidades && historico.map((item) => item.no()),
    el('div', { class: 'linha entre' },
      ehPacote ? el('span') : el('button', { class: 'link', onclick: () => irPara('pagar', { m: null }) }, 'Lançar outro mês'),
      el('button', { class: 'link', onclick: fecharFolha }, 'Fechar')
    ),
  ];
}

function linhaPacote(a, k) {
  return el('div', { class: 'mensalidade' },
    el('div', { class: 'linha entre topo' },
      el('div', {}, el('h3', {}, `Pacote de ${aulasTxt(k.aulas)}`), el('p', { class: 'pequeno suave' }, `Recebido em ${dataBR(k.recebidoEm)} · ${dinheiro(k.valor)}`)),
      el('span', { class: 'chip lima' }, 'Pago')
    ),
    el('div', { class: 'linha' }, el('button', { class: 'link pequeno', onclick: () => abrirPacote(a, k) }, 'Corrigir'))
  );
}

function linhaAula(a, u) {
  return el('div', { class: 'mensalidade' },
    el('div', { class: 'linha entre' },
      el('p', {}, `Aula em ${dataBR(u.data)}`),
      el('button', {
        class: 'link pequeno',
        'aria-label': `Apagar aula de ${dataBR(u.data)}`,
        onclick: () => {
          if (confirm(`Apagar a aula de ${dataBR(u.data)}?`)) agirNaFolha(() => api(`alunos/${a.id}/aulas/${u.id}`, 'DELETE'));
        },
      }, 'Apagar')
    )
  );
}

// Registrar ou corrigir um pacote pago.
function folhaPacote() {
  const a = alunoDaFolha();
  const k = folha.k;
  const aulas = el('input', { id: 'kAulas', type: 'number', min: '1', max: '200', required: true, inputmode: 'numeric', value: k?.aulas || a.pacoteAulas || '' });
  const valor = el('input', { id: 'kValor', type: 'text', inputmode: 'decimal', required: true, placeholder: 'Ex.: 800,00', value: paraCampoValor(k?.valor || a.valor) });
  const data = el('input', { id: 'kData', type: 'date', required: true, max: dados.hoje, value: k?.recebidoEm || dados.hoje });
  const voltar = () => (folha.mensalidades ? irPara('aluno', { k: null }) : fecharFolha());
  const faltando = avisoNoFormulario();
  return [
    el('div', {}, el('p', { class: 'pequeno suave' }, a.nome), el('h2', {}, k ? 'Corrigir pacote' : 'Pacote pago')),
    a.pacoteInformado && !k && el('p', { class: 'suave' }, 'O aluno avisou que pagou. Confira no banco antes de salvar.'),
    erro && el('p', { class: 'erro', role: 'alert' }, erro),
    el('form', {
      class: 'coluna',
      onsubmit: (e) => {
        e.preventDefault();
        const centavos = paraCentavos(valor.value);
        if (centavos < 1) return faltando.mostrar('Informe o valor recebido.');
        agirNaFolha(async () => {
          const dadosPacote = { aulas: Number(aulas.value), valor: centavos, data: data.value };
          await (k ? api(`alunos/${a.id}/pacotes/${k.id}`, 'PUT', dadosPacote) : api(`alunos/${a.id}/pacotes`, 'POST', dadosPacote));
          folha = { tipo: 'aluno', id: a.id, mensalidades: folha.mensalidades, anamnese: folha.anamnese };
        });
      },
    },
      el('div', { class: 'dupla' },
        el('div', { class: 'campo' }, el('label', { for: 'kAulas' }, 'Aulas no pacote'), aulas),
        el('div', { class: 'campo' }, el('label', { for: 'kValor' }, 'Valor recebido (R$)'), valor)
      ),
      el('div', { class: 'campo' }, el('label', { for: 'kData' }, 'Recebido em'), data),
      el('p', { class: 'pequeno suave' }, 'As aulas entram no saldo do aluno, e o valor entra no faturamento do dia do recebimento.'),
      faltando,
      el('button', { class: 'botao', type: 'submit' }, k ? 'Salvar correção' : 'Registrar pacote')
    ),
    k && el('button', {
      class: 'botao claro menor',
      onclick: () => {
        if (confirm('Apagar este pacote? As aulas dele saem do saldo e o valor sai do faturamento.')) {
          agirNaFolha(async () => {
            await api(`alunos/${a.id}/pacotes/${k.id}`, 'DELETE');
            folha = { tipo: 'aluno', id: a.id, mensalidades: folha.mensalidades, anamnese: folha.anamnese };
          });
        }
      },
    }, 'Apagar pacote'),
    el('button', { class: 'link', onclick: voltar }, 'Voltar'),
  ];
}

// Registrar uma aula dada em outro dia.
function folhaAula() {
  const a = alunoDaFolha();
  const data = el('input', { id: 'uData', type: 'date', required: true, max: dados.hoje, value: dados.hoje });
  return [
    el('div', {}, el('p', { class: 'pequeno suave' }, a.nome), el('h2', {}, 'Registrar aula')),
    erro && el('p', { class: 'erro', role: 'alert' }, erro),
    el('form', {
      class: 'coluna',
      onsubmit: (e) => {
        e.preventDefault();
        agirNaFolha(async () => {
          await api(`alunos/${a.id}/aulas`, 'POST', { data: data.value });
          folha = { tipo: 'aluno', id: a.id, mensalidades: folha.mensalidades, anamnese: folha.anamnese };
        });
      },
    },
      el('div', { class: 'campo' }, el('label', { for: 'uData' }, 'Dia da aula'), data),
      el('button', { class: 'botao', type: 'submit' }, 'Registrar aula')
    ),
    el('button', { class: 'link', onclick: () => irPara('aluno') }, 'Voltar'),
  ];
}

function folhaPagar() {
  const a = alunoDaFolha();
  const m = folha.m;
  const mes = el('input', { id: 'mesRef', type: 'month', required: true, value: dados.hoje.slice(0, 7) });
  const quantos = el('select', { id: 'quantos' }, [1, 2, 3, 4, 5, 6, 12].map((n) => el('option', { value: n }, n === 1 ? '1 mês' : `${n} meses`)));
  const data = el('input', { id: 'dataRec', type: 'date', required: true, max: dados.hoje, value: m?.recebidoEm || (m?.situacao === 'anterior' ? m.vencimento : dados.hoje) }); // mês antigo: sugere a data daquele mês
  const valor = el('input', { id: 'valorRec', type: 'text', inputmode: 'decimal', required: true, value: paraCampoValor(m?.valorRecebido || m?.valor || a.valor) });
  const acao = (nome) => agirNaFolha(async () => {
    await api(`alunos/${a.id}/mensalidades/${m.mes}`, 'POST', { acao: nome });
    folha = { tipo: 'aluno', id: a.id, mensalidades: folha.mensalidades, anamnese: folha.anamnese };
  });
  const faltando = avisoNoFormulario();
  return [
    el('div', {}, el('p', { class: 'pequeno suave' }, a.nome), el('h2', {}, m ? maiuscula(m.rotulo) : 'Lançar um recebimento')),
    erro && el('p', { class: 'erro', role: 'alert' }, erro),
    m?.situacao === 'anterior' && el('p', { class: 'suave' }, 'Este mês é de antes do controle pelo app. Se foi recebido, salve como pago. Se ficou em aberto, marque como atrasado: ele entra na conta do aluno e na fila de lembretes.'),
    el('form', {
      class: 'coluna',
      onsubmit: (e) => {
        e.preventDefault();
        const centavos = paraCentavos(valor.value);
        if (centavos < 1) return faltando.mostrar('Informe o valor recebido.');
        if (!m && !mes.value) return faltando.mostrar('Escolha a partir de qual mês.');
        agirNaFolha(async () => {
          // Um lançamento por mês: quem paga três meses de uma vez gera três mensalidades pagas.
          // Mês que já estava pago fica como está (para mudar, é pelo "Corrigir" dele).
          let [ano, numero] = (m ? m.mes : mes.value).split('-').map(Number);
          const jaPagos = [];
          let lancados = 0;
          for (let i = 0; i < (m ? 1 : Number(quantos.value)); i++) {
            const referencia = `${ano}-${String(numero).padStart(2, '0')}`;
            const r = await api(`alunos/${a.id}/mensalidades/${referencia}`, 'POST', { acao: 'pagar', data: data.value, valor: centavos, ...(m ? {} : { seNaoPago: true }) });
            if (r.jaPago) jaPagos.push(referencia);
            else lancados++;
            numero++;
            if (numero > 12) { numero = 1; ano++; }
          }
          const nomeMes = (ref) => new Date(Date.UTC(Number(ref.slice(0, 4)), Number(ref.slice(5)) - 1, 15)).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
          const aviso = jaPagos.length
            ? `${lancados ? `${lancados === 1 ? '1 mês lançado' : `${lancados} meses lançados`}. ` : ''}${jaPagos.length === 1 ? `${maiuscula(nomeMes(jaPagos[0]))} já estava pago e` : `${jaPagos.map(nomeMes).join(', ')} já estavam pagos e`} não mudou. Para alterar, use "Corrigir" no mês.`
            : null;
          folha = { tipo: 'aluno', id: a.id, mensalidades: folha.mensalidades, anamnese: folha.anamnese, aviso };
        });
      },
    },
      !m && el('div', { class: 'dupla' },
        el('div', { class: 'campo' }, el('label', { for: 'mesRef' }, 'A partir de qual mês'), mes),
        el('div', { class: 'campo' }, el('label', { for: 'quantos' }, 'Quantos meses'), quantos)
      ),
      !m && el('p', { class: 'pequeno suave' }, 'Vale para meses passados e futuros. Para quem paga adiantado, escolha os próximos meses.'),
      el('div', { class: 'dupla' },
        el('div', { class: 'campo' }, el('label', { for: 'dataRec' }, 'Recebido em'), data),
        el('div', { class: 'campo' }, el('label', { for: 'valorRec' }, m ? 'Valor recebido (R$)' : 'Valor por mês (R$)'), valor)
      ),
      el('p', { class: 'pequeno suave' }, 'O valor entra no faturamento do mês em que foi recebido.'),
      faltando,
      el('button', { class: 'botao', type: 'submit' }, m?.situacao === 'pago' ? 'Salvar correção' : 'Salvar como pago')
    ),
    m && m.situacao !== 'pendente' && m.situacao !== 'atrasado' && el('button', { class: 'botao claro menor', onclick: () => acao('reabrir') }, m.situacao === 'pago' ? (m.adiantado ? 'Desfazer pagamento adiantado' : 'Desfazer pagamento') : m.situacao === 'anterior' ? 'Não foi pago: marcar como atrasado' : 'Voltar a cobrar este mês'),
    m && (m.situacao === 'pendente' || m.situacao === 'atrasado') && el('button', { class: 'botao claro menor', onclick: () => acao('dispensar') }, 'Dispensar esta mensalidade'),
    el('button', { class: 'link', onclick: () => irPara('aluno') }, 'Voltar'),
  ];
}

// Cadastro pelo personal (aluno novo) ou edição de um aluno existente.
// Lista de dias 1 a 31 que começa sem escolha, para o personal decidir de propósito.
// 29, 30 e 31 vencem no último dia dos meses mais curtos (o servidor ajusta mês a mês).
const AVISO_FIM_DE_MES = () => el('p', { class: 'pequeno suave', style: 'margin-top: -6px' }, 'Dias 29, 30 e 31: nos meses mais curtos, vence no último dia do mês.');

function seletorDia(id, valor) {
  return el('select', { id, required: true },
    el('option', { value: '', disabled: true, selected: !valor }, 'Escolha'),
    Array.from({ length: 31 }, (_, i) => el('option', { value: String(i + 1), selected: valor === i + 1 }, 'Dia ' + (i + 1)))
  );
}

// Aviso de campo faltando dentro do formulário: não redesenha a tela, para nada do que já foi preenchido se perder.
function avisoNoFormulario() {
  const no = el('p', { class: 'erro', role: 'alert', hidden: true });
  no.mostrar = (texto) => {
    no.textContent = texto;
    no.hidden = false;
    no.scrollIntoView({ block: 'nearest' });
    // Some assim que a pessoa mexe no formulário de novo.
    no.closest('form')?.addEventListener('input', () => (no.hidden = true), { once: true });
    no.closest('form')?.addEventListener('click', (e) => { if (e.target.closest('.opcao')) no.hidden = true; }, { once: true });
  };
  return no;
}

// Campos de cobrança, iguais no cadastro, na edição e na confirmação do convite:
// mensalidade (valor + dia de vencimento) ou pacote de aulas (aulas + valor do pacote).
function camposCobranca(prefixo, a, { novo }) {
  let modo = a?.modo === 'pacote' ? 'pacote' : 'mensal';
  const id = (n) => prefixo + n;
  const valor = el('input', { id: id('Valor'), type: 'text', inputmode: 'decimal', placeholder: 'Ex.: 250,00', value: a?.valor && a.modo !== 'pacote' ? paraCampoValor(a.valor) : '' });
  const dia = seletorDia(id('Dia'), a?.diaVenc || null);
  dia.required = false; // validado abaixo: o campo some quando a cobrança é por pacote
  const primeira = el('select', { id: id('Primeira') }, el('option', { value: 'atual' }, 'Neste mês'), el('option', { value: 'proximo' }, 'No mês que vem'));
  const aulas = el('input', { id: id('Aulas'), type: 'number', min: '1', max: '200', inputmode: 'numeric', placeholder: 'Ex.: 10', value: a?.pacoteAulas || '' });
  const valorPacote = el('input', { id: id('ValorPacote'), type: 'text', inputmode: 'decimal', placeholder: 'Ex.: 800,00', value: a?.modo === 'pacote' && a.valor ? paraCampoValor(a.valor) : '' });
  const pago = el('input', { type: 'checkbox', id: id('Pago') });
  const rot = (texto, campoEl) => el('div', { class: 'campo' }, el('label', { for: campoEl.id }, texto), campoEl);

  const mensal = el('div', { class: 'coluna', hidden: modo !== 'mensal' },
    el('div', { class: 'dupla' }, rot('Mensalidade (R$)', valor), rot('Dia do vencimento', dia)),
    AVISO_FIM_DE_MES(),
    novo && el('div', { class: 'campo' },
      el('label', { for: primeira.id }, 'Primeira mensalidade a controlar'), primeira,
      el('p', { class: 'pequeno suave' }, 'Escolha "No mês que vem" se a deste mês já está resolvida.'))
  );
  const pacote = el('div', { class: 'coluna', hidden: modo !== 'pacote' },
    el('div', { class: 'dupla' }, rot('Aulas no pacote', aulas), rot('Valor do pacote (R$)', valorPacote)),
    el('p', { class: 'pequeno suave' }, 'Você marca cada aula dada, e o app mostra quantas restam e avisa quando o pacote acabar.'),
    (novo || a?.modo !== 'pacote') && el('label', { class: 'marca' }, pago, el('span', {}, 'O aluno já pagou este pacote (registra o recebimento hoje)'))
  );
  const opcao = (valorModo, texto) => el('button', {
    type: 'button', class: 'opcao', 'aria-pressed': String(modo === valorModo),
    onclick: (e) => {
      modo = valorModo;
      e.currentTarget.parentElement.querySelectorAll('.opcao').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
      mensal.hidden = modo !== 'mensal';
      pacote.hidden = modo !== 'pacote';
    },
  }, texto);

  return {
    nos: [
      el('div', { class: 'pergunta', role: 'group' },
        el('p', { class: 'pergunta-titulo' }, 'Como o aluno paga?'),
        el('div', { class: 'opcoes' }, opcao('mensal', 'Mensalidade'), opcao('pacote', 'Pacote de aulas'))
      ),
      mensal,
      pacote,
    ],
    // Devolve os campos para a API, ou uma mensagem de erro.
    ler() {
      if (modo === 'pacote') {
        const n = Number(aulas.value);
        if (!(n >= 1 && n <= 200)) return { erro: 'Informe quantas aulas tem o pacote.' };
        const centavos = paraCentavos(valorPacote.value);
        if (centavos < 100) return { erro: 'Informe o valor do pacote.' };
        return { modo, valor: centavos, pacoteAulas: n, pacotePago: pago.checked };
      }
      const centavos = paraCentavos(valor.value);
      if (centavos < 100) return { erro: 'Informe o valor da mensalidade.' };
      if (!dia.value) return { erro: 'Escolha o dia do vencimento.' };
      return { modo, valor: centavos, diaVenc: Number(dia.value), primeiroMes: primeira.value };
    },
  };
}

function abrirFormulario(a) {
  erro = '';
  folha = a ? { tipo: 'form', id: a.id } : { tipo: 'form', id: null };
  desenhar();
}

function folhaFormulario() {
  const a = folha.id ? alunoDaFolha() : null;
  const p = dados.personal;
  const previa = !a && folha.previa; // cadastro a partir de uma proposta aceita
  const nome = el('input', { id: 'fNome', type: 'text', required: true, autocomplete: 'off', value: a?.nome || previa?.nome || '' });
  const whats = mascararWhats(el('input', { id: 'fWhats', type: 'tel', required: true, autocomplete: 'off', placeholder: '(62) 900000000', value: a ? whatsLocal(a.whatsapp) : previa?.whatsapp ? whatsLocal(previa.whatsapp) : '' }));
  const inicio = el('input', { id: 'fInicio', type: 'date', max: dados.hoje, value: a?.dataInicio || '' });
  const nascimento = campoAniversario('f', a?.nascimento || null, { dica: 'No dia, você recebe o aviso para mandar os parabéns.' });
  const cobranca = camposCobranca('f', a || (previa && { valor: previa.valor, diaVenc: previa.diaVenc }), { novo: !a });
  const faltando = avisoNoFormulario();
  const base = el('input', { id: 'fBase', type: 'number', min: '0', max: '600', value: a ? a.baseMeses : 0 });
  const situacao = el('select', { id: 'fSituacao' }, el('option', { value: 'ativo' }, 'Ativo'), el('option', { value: 'inativo' }, 'Inativo (parou de treinar)'));
  if (a) situacao.value = a.status === 'inativo' ? 'inativo' : 'ativo';
  const rotulado = (rotulo, campoEl, dica) => el('div', { class: 'campo' }, el('label', { for: campoEl.id }, rotulo), campoEl, dica && el('p', { class: 'pequeno suave' }, dica));
  // Presencial ou online: aparece para quem atende dos dois jeitos (ou quando o aluno já está no outro).
  const padraoModalidade = p.modalidades === 'online' ? 'online' : 'presencial';
  let modalidade = a?.modalidade || (folha.modalidade ?? padraoModalidade);
  const mostrarModalidade = p.modalidades === 'ambos' || (a && a.modalidade !== padraoModalidade);
  const campoModalidade = mostrarModalidade && el('div', { class: 'pergunta', role: 'group' },
    el('p', { class: 'pergunta-titulo' }, 'Modalidade'),
    el('div', { class: 'opcoes' },
      ['presencial', 'online'].map((valor) => el('button', {
        type: 'button', class: 'opcao', 'aria-pressed': String(modalidade === valor),
        onclick: (e) => {
          modalidade = valor;
          folha.modalidade = valor;
          e.currentTarget.parentElement.querySelectorAll('.opcao').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
        },
      }, ROTULO_MODALIDADE[valor]))
    ),
    el('p', { class: 'pequeno suave' }, a?.horarios?.length
      ? 'Se mudar para online, os horários do aluno saem da agenda.'
      : 'Aluno online não tem horário na agenda.')
  );

  return [
    el('h2', {}, a ? 'Editar ' + primeiro(a.nome) : 'Novo aluno'),
    previa && el('p', { class: 'aviso' }, 'Dados da proposta aceita já preenchidos. Confira e cadastre.'),
    erro && el('p', { class: 'erro', role: 'alert' }, erro),
    el('form', {
      class: 'coluna',
      onsubmit: (e) => {
        e.preventDefault();
        const nasc = nascimento.ler();
        if (nasc.erro) return faltando.mostrar(nasc.erro);
        const c = cobranca.ler();
        if (c.erro) return faltando.mostrar(c.erro);
        const campos = { nome: nome.value, whatsapp: whats.value, dataInicio: inicio.value || null, modalidade, nascimento: nasc.valor, ...c };
        agirNaFolha(async () => {
          if (a) {
            await api('alunos/' + a.id, 'PUT', { ...campos, baseMeses: campos.dataInicio ? undefined : Number(base.value), status: situacao.value });
            folha = { tipo: 'aluno', id: a.id, mensalidades: null };
          } else {
            const r = await api('alunos', 'POST', { ...campos, propostaId: previa?.propostaId });
            filtro = 'todos';
            // Com a agenda montada, o aluno presencial segue direto para os horários (dá para deixar para depois).
            folha = dados.agenda && modalidade === 'presencial' ? { tipo: 'horarios', id: r.id, escolhidos: new Set(), voltar: false, recemCadastrado: true } : null;
          }
        });
      },
    },
      rotulado('Nome completo', nome),
      rotulado('Celular / WhatsApp', whats),
      campoModalidade,
      nascimento.no,
      rotulado('Início dos treinos (opcional)', inicio, 'Serve para contar os meses de treino na trilha do aluno.'),
      cobranca.nos,
      a && rotulado('Situação', situacao, 'Aluno inativo não gera novas cobranças. Para uma parada temporária, registre uma pausa.'),
      a && !inicio.value && rotulado('Meses de treino antes do controle', base, 'Sem a data de início, informe aqui quantos meses o aluno já treinava. Só afeta a trilha e os selos.'),
      faltando,
      el('button', { class: 'botao', type: 'submit' }, a ? 'Salvar' : 'Cadastrar aluno')
    ),
    el('div', { class: 'linha entre' },
      a ? el('button', {
        class: 'link',
        onclick: () => {
          if (confirm(`Excluir ${a.nome} e todo o histórico de mensalidades? Isso não pode ser desfeito.`)) {
            agirNaFolha(async () => {
              await api('alunos/' + a.id, 'DELETE');
              folha = null;
            });
          }
        },
      }, 'Excluir aluno') : el('span'),
      el('button', { class: 'link', onclick: () => (a ? irPara('aluno') : fecharFolha()) }, a ? 'Voltar' : 'Fechar')
    ),
  ];
}

// ---------- Propostas ----------
// O personal preenche o modelo uma vez (dados profissionais, valores e condições). Depois, cada proposta é só
// escolher para quem, a modalidade e, se quiser, um plano em destaque. O aluno aceita pelo link com nome e CPF.

const SITUACAO_PROPOSTA = { enviada: ['neutro', 'Enviada'], vista: ['neutro', 'Vista'], aceita: ['lima', 'Aceita'], vencida: ['vazio', 'Vencida'] };
const linkProposta = (x) => `${location.origin}/p/${x.token}`;
const modeloAtual = () => dados.personal.proposta;
let propostasAbertas = false; // lista completa na aba Novos

// Proposta aceita mais recente de um aluno (pelo vínculo ou pelo WhatsApp).
function propostaDoAluno(a) {
  return (dados.propostas || []).find((x) => x.aceite && (x.alunoId === a.id || (!x.alunoId && x.whatsapp && x.whatsapp === a.whatsapp))) || null;
}
const alunoDaProposta = (x) => dados.alunos.find((a) => a.id === x.alunoId || (!x.alunoId && x.whatsapp && a.whatsapp === x.whatsapp)) || null;

// Modalidades que o personal pode oferecer numa proposta (mais a do aluno, se for outra).
function modalidadesDaProposta(a) {
  const lista = dados.personal.modalidades === 'ambos' ? ['presencial', 'online'] : [dados.personal.modalidades === 'online' ? 'online' : 'presencial'];
  if (a && !lista.includes(a.modalidade)) lista.push(a.modalidade);
  return lista;
}

function abrirModeloProposta(depois = null, extra = null) {
  erro = '';
  const base = JSON.parse(JSON.stringify(modeloAtual() || modeloPadrao(dados.personal)));
  // Modelo salvo sem uma das seções (ex.: começou a atender online depois): completa com o padrão.
  const padrao = modeloPadrao(dados.personal);
  for (const m of ['presencial', 'online']) if (!base[m]) base[m] = padrao[m];
  base.textos = { presencial: null, online: null, ...base.textos };
  if (base.whatsapp) base.whatsapp = whatsLocal(base.whatsapp);
  folha = { tipo: 'modeloProposta', modelo: base, depois, extra };
  desenhar();
}

function abrirNovaProposta(a = null, previa = {}) {
  const modalidade = previa.modalidade || a?.modalidade || modalidadesDaProposta(a)[0];
  const nova = {
    tipo: 'novaProposta',
    rascunho: { alunoId: a?.id || null, nome: a?.nome || previa.nome || '', whatsapp: a ? whatsLocal(a.whatsapp) : previa.whatsapp ? whatsLocal(previa.whatsapp) : '', modalidade, destaque: null, diaVenc: a?.diaVenc || previa.dia || null, observacao: '' },
  };
  if (faltaNoModelo(modeloAtual(), modalidade)) return abrirModeloProposta(nova, modalidade);
  erro = '';
  folha = nova;
  desenhar();
}

function abrirProposta(x, extra = {}) {
  erro = '';
  folha = { tipo: 'proposta', id: null, proposta: x.id, ...extra };
  desenhar();
}

// Linhas de valores de um tipo (planos mensais, por aula, em grupo): descrição + valor + remover.
function linhasDePreco(secao, grupo) {
  const itens = secao.precos.filter((x) => x.grupo === grupo);
  const info = GRUPOS[grupo];
  return el('div', { class: 'coluna', style: 'gap: 8px' },
    el('p', { class: 'rotulo-campo' }, `${info.rotulo} `, el('span', { class: 'suave', style: 'font-weight: 400' }, `(valor ${info.unidade})`)),
    itens.map((item) => el('div', { class: 'linha-preco' },
      el('input', { type: 'text', 'aria-label': 'Descrição', placeholder: info.exemplo, maxlength: '60', value: item.descricao, oninput: (e) => { item.descricao = e.target.value; } }),
      el('input', { type: 'text', inputmode: 'decimal', 'aria-label': `Valor de ${item.descricao || 'item'} em reais`, placeholder: 'R$', value: paraCampoValor(item.valor), oninput: (e) => { item.valor = paraCentavos(e.target.value) || null; } }),
      el('button', { type: 'button', class: 'icone-botao', 'aria-label': 'Remover', onclick: () => { secao.precos.splice(secao.precos.indexOf(item), 1); desenhar(); } }, '×')
    )),
    el('button', { type: 'button', class: 'link pequeno', style: 'align-self: flex-start; min-height: 32px', onclick: () => { secao.precos.push({ grupo, descricao: '', valor: null }); desenhar(); } }, '+ Adicionar')
  );
}

// Texto em várias linhas (formação, o que está incluso): uma por linha.
const campoLinhas = (id, rotulo, valor, aoMudar, dica, placeholder = '') => el('div', { class: 'campo' },
  el('label', { for: id }, rotulo),
  el('textarea', { id, rows: '4', placeholder, value: valor.join('\n'), style: 'min-height: 104px', oninput: (e) => aoMudar(e.target.value.split('\n')) }),
  dica && el('p', { class: 'pequeno suave' }, dica)
);

function folhaModeloProposta() {
  const m = folha.modelo;
  const c = m.condicoes;
  const atende = new Set(modalidadesDaProposta(null));
  if (folha.extra) atende.add(folha.extra);
  const temPresencial = atende.has('presencial');
  const faltando = avisoNoFormulario();
  const num = (chave, rotulo, unidade) => {
    const [min, max] = LIMITES[chave];
    return el('div', { class: 'campo' },
      el('label', { for: 'cond-' + chave }, rotulo),
      el('div', { class: 'grupo-link' },
        el('input', { id: 'cond-' + chave, type: 'number', inputmode: 'numeric', min: String(min), max: String(max), value: c[chave] ?? '', oninput: (e) => { c[chave] = e.target.value === '' ? '' : Number(e.target.value); }, onchange: () => desenharTextos() }),
        el('span', { style: 'padding: 0 14px 0 4px; font-size: 14px' }, unidade)
      )
    );
  };
  const formas = el('div', { class: 'filtros' },
    Object.entries(FORMAS).map(([valor, rotulo]) => el('button', {
      type: 'button', class: 'filtro', 'aria-pressed': String(c.formas.includes(valor)),
      onclick: (e) => {
        c.formas = c.formas.includes(valor) ? c.formas.filter((f) => f !== valor) : [...c.formas, valor];
        e.currentTarget.setAttribute('aria-pressed', String(c.formas.includes(valor)));
      },
    }, rotulo))
  );
  const secaoModalidade = (mod) => {
    const s = m[mod];
    return el('div', { class: 'cartao' },
      el('h3', {}, mod === 'online' ? 'Consultoria online' : 'Presencial'),
      mod === 'presencial' && campo('Onde você atende (opcional)', { id: 'mLocais', type: 'text', maxlength: '160', placeholder: 'Ex.: academias, condomínios e atendimento em casa', value: s.locais || '', oninput: (e) => { s.locais = e.target.value; } }),
      GRUPOS_DA_MODALIDADE[mod].map((g) => linhasDePreco(s, g)),
      el('p', { class: 'pequeno suave' }, 'Linhas sem valor não entram na proposta.'),
      campoLinhas('mIncluso' + mod, 'O que está incluso', s.incluso, (v) => { s.incluso = v; }, 'Um item por linha. Aparece com um ✓ na proposta.')
    );
  };

  // Editor do texto das condições. Enquanto o personal não mexe, mostra o texto padrão gerado dos números.
  // Ao editar qualquer campo, a modalidade passa a usar o texto próprio (os números deixam de mudar o texto).
  const modsTexto = ['presencial', 'online'].filter((x) => atende.has(x));
  if (!modsTexto.includes(folha.textoAba)) folha.textoAba = modsTexto[0];
  const caixaTextos = el('div', { class: 'coluna', style: 'gap: 12px; margin-top: 12px' });
  // A caixa de texto cresce com o conteúdo, para a condição aparecer inteira.
  const ajustarAltura = (t) => { if (!t.offsetParent) return; t.style.height = 'auto'; t.style.height = t.scrollHeight + 3 + 'px'; };
  const ajustarTodas = () => requestAnimationFrame(() => caixaTextos.querySelectorAll('textarea').forEach(ajustarAltura));
  function textoPadrao(mod) {
    const cond = Object.fromEntries(Object.entries(LIMITES).map(([k, [, , padrao]]) => [k, c[k] === '' || c[k] == null ? padrao : c[k]]));
    return textosCondicoes(mod, { ...cond, formas: c.formas.length ? c.formas : ['pix'] }, null)
      .filter((x) => x.titulo !== DESISTENCIA.titulo);
  }
  function desenharTextos() {
    const mod = folha.textoAba;
    const proprio = !!m.textos[mod];
    const lista = m.textos[mod] || textoPadrao(mod);
    const assumir = () => { if (!m.textos[mod]) m.textos[mod] = lista; };
    caixaTextos.replaceChildren(...[
      modsTexto.length > 1 && el('div', { class: 'filtros' }, modsTexto.map((x) => el('button', {
        type: 'button', class: 'filtro', 'aria-pressed': String(x === mod), onclick: () => { folha.textoAba = x; desenharTextos(); },
      }, x === 'online' ? 'Online' : 'Presencial'))),
      el('p', { class: 'pequeno suave' }, proprio
        ? 'Você está usando o seu texto. Os números acima não mudam mais estas condições.'
        : 'Este é o texto padrão. Toque em qualquer trecho para mudar.'),
      ...lista.map((x) => el('div', { class: 'condicao-edicao' },
        el('div', { class: 'linha', style: 'gap: 8px' },
          el('input', { type: 'text', class: 'cresce', 'aria-label': 'Título da condição', maxlength: '40', placeholder: 'Título', value: x.titulo, oninput: (e) => { assumir(); x.titulo = e.target.value; } }),
          el('button', { type: 'button', class: 'icone-botao', 'aria-label': 'Remover condição', onclick: () => { assumir(); lista.splice(lista.indexOf(x), 1); desenharTextos(); } }, '×')
        ),
        el('textarea', { rows: '3', 'aria-label': 'Texto de ' + (x.titulo || 'condição'), maxlength: '600', value: x.texto, oninput: (e) => { assumir(); x.texto = e.target.value; ajustarAltura(e.target); } })
      )),
      el('button', { type: 'button', class: 'link pequeno', style: 'align-self: flex-start; min-height: 32px', onclick: () => { assumir(); lista.push({ titulo: '', texto: '' }); desenharTextos(); caixaTextos.querySelector('.condicao-edicao:last-of-type input')?.focus(); } }, '+ Adicionar condição'),
      mod === 'online' && el('div', { class: 'condicao-edicao fixa' },
        el('p', { class: 'pequeno', style: 'font-weight: 600' }, DESISTENCIA.titulo + ' · prazo legal, entra sempre'),
        el('p', { class: 'pequeno suave' }, DESISTENCIA.texto)
      ),
      proprio && el('button', { type: 'button', class: 'link pequeno', style: 'align-self: flex-start; min-height: 32px', onclick: () => { if (confirm('Voltar ao texto padrão? O texto que você escreveu será descartado.')) { m.textos[mod] = null; desenharTextos(); } } }, 'Voltar ao texto padrão'),
    ].filter(Boolean));
    ajustarTodas();
  }
  desenharTextos();

  function ler() {
    const cref = m.cref.trim();
    if (cref.length < 3) return { erro: 'Informe o seu CREF.' };
    if (!m.whatsapp.trim()) return { erro: 'Informe o WhatsApp para contato.' };
    if (!c.formas.length) return { erro: 'Escolha ao menos uma forma de pagamento.' };
    const saida = JSON.parse(JSON.stringify(m));
    for (const mod of ['presencial', 'online']) {
      const linhas = saida[mod].precos.filter((x) => x.valor || x.descricao.trim());
      const semDescricao = linhas.find((x) => x.valor && !x.descricao.trim());
      if (semDescricao) return { erro: `Escreva a descrição do valor de ${reais(semDescricao.valor)}.` };
      saida[mod].precos = linhas.filter((x) => x.valor);
    }
    for (const mod of ['presencial', 'online']) {
      const lista = saida.textos?.[mod];
      if (!lista) continue;
      const itens = lista.map((x) => ({ titulo: x.titulo.trim(), texto: x.texto.trim() })).filter((x) => x.titulo || x.texto);
      const incompleta = itens.find((x) => !x.titulo || !x.texto);
      if (incompleta) return { erro: incompleta.titulo ? `Escreva o texto da condição "${incompleta.titulo}".` : 'Toda condição precisa de um título.' };
      saida.textos[mod] = itens.length ? itens : null;
    }
    const precisa = folha.depois?.rascunho?.modalidade;
    if (precisa && !saida[precisa].precos.length) return { erro: `Informe ao menos um valor ${precisa === 'online' ? 'da consultoria online' : 'do presencial'}.` };
    return { modelo: saida };
  }

  return [
    el('h2', {}, 'Modelo da proposta'),
    el('p', { class: 'suave' }, folha.depois ? 'Antes da primeira proposta, preencha seus dados uma vez. Depois, cada proposta leva poucos segundos.' : 'Usado em todas as propostas. Propostas já enviadas não mudam.'),
    erro && el('p', { class: 'erro', role: 'alert' }, erro),
    el('form', {
      class: 'coluna', style: 'gap: 14px',
      onsubmit: async (e) => {
        e.preventDefault();
        const r = ler();
        if (r.erro) return faltando.mostrar(r.erro);
        erro = '';
        try {
          await api('conta/proposta', 'PUT', r.modelo);
          await carregar();
          folha = folha.depois || null;
        } catch (err) {
          erro = err.message;
        }
        desenhar();
        if (erro) document.querySelector('.folha')?.scrollTo({ top: 0, behavior: 'smooth' });
      },
    },
      el('div', { class: 'cartao' },
        el('h3', {}, 'Sobre você'),
        el('p', { class: 'pequeno suave' }, `Aparece como ${P()}, ${TITULO_PROFISSIONAL}. O nome muda na aba Conta.`),
        el('div', { class: 'dupla' },
          campo('CREF', { id: 'mCref', type: 'text', required: true, maxlength: '30', autocapitalize: 'characters', placeholder: '000000-G/GO', value: m.cref, oninput: (e) => { m.cref = e.target.value; } }),
          campo('Atua desde', { id: 'mDesde', type: 'number', inputmode: 'numeric', min: '1960', max: String(new Date().getFullYear()), placeholder: 'Ano', value: m.desde || '', oninput: (e) => { m.desde = e.target.value ? Number(e.target.value) : null; } })
        ),
        el('p', { class: 'pequeno suave', style: 'margin-top: -6px' }, 'Com o ano, a proposta mostra seus anos de experiência sempre atualizados.'),
        campo('WhatsApp para contato', { id: 'mWhats', type: 'tel', required: true, placeholder: '(62) 900000000', value: m.whatsapp, oninput: (e) => { e.target.value = formatarWhats(e.target.value); m.whatsapp = e.target.value; } }),
        campo('E-mail para contato (opcional)', { id: 'mEmail', type: 'email', autocapitalize: 'none', value: m.email || '', oninput: (e) => { m.email = e.target.value; } }),
        campoLinhas('mFormacao', 'Formação e experiência', m.formacao, (v) => { m.formacao = v; }, 'Um item por linha, como no seu currículo.',
          'Graduação em Educação Física\nPós-graduação em Fisiologia do Exercício\nCertificação em treinamento funcional'),
        campo('CPF ou CNPJ (opcional)', { id: 'mDoc', type: 'text', inputmode: 'numeric', maxlength: '20', value: m.documento || '', oninput: (e) => { m.documento = e.target.value; } }, 'input', 'Se preencher, aparece na proposta para identificar você.')
      ),
      temPresencial && secaoModalidade('presencial'),
      atende.has('online') && secaoModalidade('online'),
      el('div', { class: 'cartao' },
        el('h3', {}, 'Pagamento e condições'),
        el('div', { class: 'campo' }, el('span', { class: 'rotulo-campo' }, 'Formas de pagamento'), formas),
        temPresencial && el('div', { class: 'dupla' }, num('antecedencia', 'Aviso para remarcar', 'horas'), num('reposicoes', 'Reposições por mês', 'aulas')),
        el('div', { class: 'dupla' }, num('atraso', 'Suspende após', 'dias'), num('pausa', 'Pausa por ano', 'dias')),
        el('div', { class: 'dupla' }, num('avisoPrevio', 'Aviso para encerrar', 'dias'), num('validade', 'Validade da proposta', 'dias')),
        el('p', { class: 'pequeno suave' }, 'O texto das condições sai pronto destes números, curto e sem multa. Se quiser, você muda o texto abaixo. ' +
          (atende.has('online') ? 'No online, entra também o prazo legal de 7 dias para desistir.' : '')),
        el('details', { open: !!folha.textoAberto, ontoggle: (e) => { folha.textoAberto = e.target.open; ajustarTodas(); } },
          el('summary', { class: 'pequeno', style: 'cursor: pointer; font-weight: 600' }, 'Ver e editar o texto das condições'),
          caixaTextos
        )
      ),
      faltando,
      el('button', { class: 'botao', type: 'submit' }, folha.depois ? 'Salvar e continuar' : 'Salvar modelo')
    ),
    el('button', { class: 'link', onclick: fecharFolha }, 'Fechar'),
  ];
}

function folhaNovaProposta() {
  const r = folha.rascunho;
  const a = r.alunoId ? dados.alunos.find((x) => x.id === r.alunoId) : null;
  const modelo = modeloAtual();
  const opcoesModalidade = modalidadesDaProposta(a);
  const precos = modelo?.[r.modalidade]?.precos || [];
  const faltando = avisoNoFormulario();
  const dia = seletorDia('npDia', r.diaVenc);
  dia.required = false;
  dia.addEventListener('change', () => { r.diaVenc = Number(dia.value) || null; });
  const nomeInput = !a && el('input', { id: 'npNome', type: 'text', required: true, autocomplete: 'off', value: r.nome, oninput: (e) => { r.nome = e.target.value; } });
  const whatsInput = !a && mascararWhats(el('input', { id: 'npWhats', type: 'tel', autocomplete: 'off', placeholder: '(62) 900000000', value: r.whatsapp, oninput: (e) => { r.whatsapp = e.target.value; } }));
  const rotulo = (texto, no, dica) => el('div', { class: 'campo' }, el('label', { for: no.id }, texto), no, dica && el('p', { class: 'pequeno suave' }, dica));
  const textoPreco = (x) => `${x.descricao} · ${reais(x.valor)}${GRUPOS[x.grupo].unidade}`;

  return [
    el('h2', {}, 'Nova proposta'),
    erro && el('p', { class: 'erro', role: 'alert' }, erro),
    el('form', {
      class: 'coluna', style: 'gap: 14px',
      onsubmit: async (e) => {
        e.preventDefault();
        if (!a && r.nome.trim().length < 2) return faltando.mostrar('Escreva o nome de quem vai receber.');
        if (!precos.length) return faltando.mostrar('Cadastre ao menos um valor desta modalidade no modelo.');
        erro = '';
        try {
          const criada = await api('propostas', 'POST', {
            alunoId: r.alunoId, nome: r.nome, whatsapp: r.whatsapp || null, modalidade: r.modalidade,
            destaque: r.destaque, diaVenc: r.diaVenc, observacao: r.observacao,
          });
          await carregar();
          folha = { tipo: 'proposta', id: null, proposta: criada.id, recemCriada: true };
        } catch (err) {
          erro = err.message;
        }
        desenhar();
      },
    },
      a
        ? el('div', { class: 'cartao', style: 'padding: 14px 16px; gap: 2px' }, el('p', { class: 'pequeno suave' }, 'Para'), el('h3', {}, a.nome))
        : el('div', { class: 'coluna', style: 'gap: 14px' },
          rotulo('Nome de quem vai receber', nomeInput),
          rotulo('WhatsApp (opcional)', whatsInput, 'Com o número, a proposta já abre na conversa certa.')),
      opcoesModalidade.length > 1 && el('div', { class: 'pergunta', role: 'group' },
        el('p', { class: 'pergunta-titulo' }, 'Modalidade'),
        el('div', { class: 'opcoes' }, opcoesModalidade.map((mod) => el('button', {
          type: 'button', class: 'opcao', 'aria-pressed': String(r.modalidade === mod),
          onclick: () => { r.modalidade = mod; r.destaque = null; desenhar(); },
        }, ROTULO_MODALIDADE[mod])))
      ),
      precos.length
        ? el('div', { class: 'pergunta', role: 'group' },
          el('p', { class: 'pergunta-titulo' }, 'Destacar um plano? (opcional)'),
          el('p', { class: 'pequeno suave', style: 'margin-top: -6px' }, 'A tabela inteira vai na proposta. O destacado aparece como sugestão para o aluno.'),
          el('div', { class: 'opcoes lista' },
            [[null, 'Sem destaque'], ...precos.map((x, i) => [i, textoPreco(x)])].map(([valor, texto]) => el('button', {
              type: 'button', class: 'opcao', 'aria-pressed': String(r.destaque === valor),
              onclick: (e) => {
                r.destaque = valor;
                e.currentTarget.parentElement.querySelectorAll('.opcao').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
              },
            }, texto)))
        )
        : el('div', { class: 'cartao' },
          el('p', { class: 'pequeno' }, `Você ainda não cadastrou valores ${r.modalidade === 'online' ? 'da consultoria online' : 'do presencial'}.`),
          el('button', { type: 'button', class: 'botao claro menor', onclick: () => abrirModeloProposta(folha, r.modalidade) }, 'Completar o modelo')
        ),
      el('details', { class: 'cartao', style: 'gap: 0', open: !!(r.observacao || (r.diaVenc && !a)) },
        el('summary', { style: 'cursor: pointer; font-weight: 600' }, 'Vencimento e observação (opcional)'),
        el('div', { class: 'coluna', style: 'margin-top: 12px' },
          rotulo('Dia do vencimento', dia, a?.diaVenc ? 'Já veio do cadastro do aluno.' : 'Sem o dia, a proposta diz "no dia combinado".'),
          el('div', { class: 'campo' },
            el('label', { for: 'npObs' }, 'Observação'),
            el('textarea', { id: 'npObs', rows: '3', maxlength: '400', style: 'min-height: 80px', placeholder: 'Ex.: primeira avaliação física por minha conta.', value: r.observacao, oninput: (e) => { r.observacao = e.target.value; } })
          )
        )
      ),
      faltando,
      el('button', { class: 'botao', type: 'submit', disabled: !precos.length }, 'Criar proposta'),
      el('p', { class: 'pequeno suave centro' }, `Vale por ${modelo?.condicoes?.validade || 7} dias. Valores e condições vêm do seu modelo. `,
        el('button', { type: 'button', class: 'link pequeno', style: 'min-height: 0', onclick: () => abrirModeloProposta(folha) }, 'Editar modelo'))
    ),
    el('button', { class: 'link', onclick: () => (r.alunoId ? abrirAluno({ id: r.alunoId }) : fecharFolha()) }, r.alunoId ? 'Voltar' : 'Fechar'),
  ];
}

const dataHoraBR = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).replace(',', ' às');

function textoEnvioProposta(x) {
  const tipo = x.modalidade === 'online' ? 'consultoria online' : 'personal trainer';
  return `Oi, ${primeiro(x.nome)}! Preparei a sua proposta de ${tipo}, com os valores e as condições. Se estiver tudo certo, é só aceitar por este link: ${linkProposta(x)}`;
}

function folhaProposta() {
  const x = (dados.propostas || []).find((p) => p.id === folha.proposta);
  if (!x) return [el('p', { class: 'suave' }, 'Proposta não encontrada.'), el('button', { class: 'link', onclick: fecharFolha }, 'Fechar')];
  const [classe, rotulo] = SITUACAO_PROPOSTA[x.situacao];
  const aluno = alunoDaProposta(x);
  const copiarBotao = el('button', {
    class: 'botao claro menor',
    onclick: async () => { copiarBotao.textContent = (await copiar(linkProposta(x))) ? 'Link copiado' : 'Não deu para copiar'; },
  }, 'Copiar link');
  const enviar = el('a', {
    class: 'botao' + (x.aceite ? ' claro menor' : ''),
    href: `https://wa.me/${x.whatsapp || ''}?text=${encodeURIComponent(textoEnvioProposta(x))}`,
    target: '_blank', rel: 'noopener',
  }, x.aceite ? 'Reenviar o link' : 'Enviar pelo WhatsApp');
  const formatarCpfPainel = (c) => String(c || '').replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
  return [
    el('div', { class: 'linha entre topo' },
      el('div', {},
        el('h2', {}, 'Proposta para ' + x.nome),
        el('p', { class: 'pequeno suave' }, `${ROTULO_MODALIDADE[x.modalidade]} · criada em ${dataBR(x.criadaEm.slice(0, 10))}${x.aceite ? '' : ` · válida até ${dataBR(x.validaAte)}`}`)
      ),
      el('span', { class: 'chip ' + classe }, rotulo)
    ),
    erro && el('p', { class: 'erro', role: 'alert' }, erro),
    folha.recemCriada && !x.aceite && el('p', { class: 'aviso' }, 'Proposta pronta. Agora é só enviar.'),
    x.plano && el('p', { class: 'pequeno' }, el('span', { class: 'suave' }, 'Plano em destaque: '), `${x.plano.descricao} · ${dinheiro(x.plano.valor)}${x.plano.mensal ? '/mês' : ''}`),
    x.aceite && el('div', { class: 'cartao', style: 'border: 1.5px solid var(--marca); background: linear-gradient(160deg, var(--superficie) 40%, var(--marca-suave))' },
      el('div', { class: 'linha', style: 'gap: 8px' }, icone('check', { tamanho: 20, cor: '#00796A', traco: 3 }), el('h3', {}, 'Aceita')),
      el('p', { class: 'pequeno' }, `Em ${dataHoraBR(x.aceite.em)}, por ${x.aceite.nome}, CPF ${formatarCpfPainel(x.aceite.cpf)}.`),
      x.aceite.imagem
        ? el('div', { class: 'linha entre' },
          el('p', { class: 'pequeno suave cresce' }, 'Autorizou o uso de imagem.'),
          el('button', {
            class: 'link pequeno',
            onclick: () => {
              if (confirm(`${primeiro(x.aceite.nome)} retirou a autorização de uso de imagem?`)) agirNaFolha(() => api(`propostas/${x.id}/imagem`, 'DELETE'));
            },
          }, 'Retirou a autorização'))
        : el('p', { class: 'pequeno suave' }, x.aceite.imagemRetiradaEm
          ? `Retirou a autorização de uso de imagem em ${dataBR(x.aceite.imagemRetiradaEm.slice(0, 10))}.`
          : 'Não autorizou o uso de imagem.'),
      aluno
        ? el('button', { class: 'botao claro menor', onclick: () => (aluno.status === 'novo' ? (folha = null, trocarAba('novos')) : abrirAluno(aluno)) },
          aluno.status === 'novo' ? 'Confirmar o cadastro na aba Novos' : 'Abrir ficha do aluno')
        : el('button', {
          class: 'botao menor',
          onclick: () => {
            erro = '';
            folha = {
              tipo: 'form', id: null, modalidade: x.modalidade,
              previa: { nome: x.aceite.nome, whatsapp: x.whatsapp, valor: x.plano?.mensal ? x.plano.valor : null, diaVenc: x.dia, propostaId: x.id },
            };
            desenhar();
          },
        }, 'Cadastrar como aluno')
    ),
    !x.aceite && x.situacao === 'vista' && el('p', { class: 'pequeno suave' }, `${primeiro(x.nome)} abriu a proposta em ${dataHoraBR(x.vistaEm)}.`),
    x.situacao === 'vencida'
      ? el('div', { class: 'coluna' },
        el('p', { class: 'pequeno suave' }, `Venceu em ${dataBR(x.validaAte)} sem aceite.`),
        el('button', { class: 'botao', onclick: () => abrirNovaProposta(aluno, { nome: x.nome, whatsapp: x.whatsapp, modalidade: x.modalidade, dia: x.dia }) }, 'Enviar uma nova'))
      : enviar,
    el('div', { class: 'dupla' },
      copiarBotao,
      el('a', { class: 'botao claro menor', href: linkProposta(x), target: '_blank', rel: 'noopener' }, 'Ver proposta')
    ),
    el('div', { class: 'linha entre' },
      el('button', {
        class: 'link',
        onclick: () => {
          const aviso = x.aceite ? `Apagar a proposta de ${x.nome}? O registro do aceite também será apagado.` : `Apagar a proposta de ${x.nome}? O link deixa de funcionar.`;
          if (confirm(aviso)) agirNaFolha(async () => { await api('propostas/' + x.id, 'DELETE'); folha = null; });
        },
      }, 'Apagar'),
      el('button', { class: 'link', onclick: fecharFolha }, 'Fechar')
    ),
  ];
}

// Cartão da aba Novos: nova proposta e as últimas enviadas.
function cartaoPropostas() {
  const lista = dados.propostas || [];
  const visiveis = propostasAbertas ? lista : lista.slice(0, 4);
  return el('div', { class: 'cartao' },
    el('div', { class: 'linha entre' },
      el('h3', {}, 'Propostas'),
      el('button', { class: 'botao menor', style: 'width: auto; padding: 0 18px', onclick: () => abrirNovaProposta() }, 'Nova proposta')
    ),
    el('p', { class: 'pequeno suave' }, modeloAtual()
      ? 'Valores, condições e aceite com CPF em um link. Você acompanha aqui quem abriu e quem aceitou.'
      : 'Mande seus valores e condições em um link profissional. O aluno aceita pelo celular, com nome e CPF. Você preenche seus dados uma vez só.'),
    visiveis.map((x) => {
      const [classe, rotulo] = SITUACAO_PROPOSTA[x.situacao];
      return el('button', { class: 'linha entre item-lista', onclick: () => abrirProposta(x) },
        el('div', { class: 'cresce', style: 'text-align: left' },
          el('p', { style: 'font-weight: 600' }, x.nome),
          el('p', { class: 'pequeno suave' }, `${ROTULO_MODALIDADE[x.modalidade]} · ${dataBR(x.criadaEm.slice(0, 10)).slice(0, 5)}`)
        ),
        el('span', { class: 'chip ' + classe }, rotulo)
      );
    }),
    lista.length > 4 && el('button', { class: 'link pequeno', style: 'align-self: flex-start', onclick: () => { propostasAbertas = !propostasAbertas; desenhar(); } },
      propostasAbertas ? 'Mostrar menos' : `Ver todas (${lista.length})`),
    modeloAtual() && el('button', { class: 'link pequeno', style: 'align-self: flex-start', onclick: () => abrirModeloProposta() }, 'Editar modelo da proposta')
  );
}

// ---------- Agenda ----------
// Mapa da semana: horários livres, ocupados, em pausa e aguardando confirmação.
// Responde na hora "quais horários você tem?" e mostra para onde dá para trocar quem já treina.

let horarioVisto = null; // horário tocado no mapa ("dia-hora")
const deChave = (k) => { const [dia, hora] = k.split('-'); return { dia: Number(dia), hora }; };
const ESTADO_OCUPANTE = { ativo: '', pausa: 'em pausa', novo: 'aguardando sua confirmação' };
const livresDaSemana = () => dados.agenda.horarios.filter((h) => h.livres > 0);
const mensagemLivres = () => textoHorariosLivres(livresDaSemana(), linkConvite());

function estadoDaCelula(h) {
  if (h.compromisso) return h.ocupantes.length ? 'conflito' : 'compromisso';
  if (h.excedente) return 'conflito';
  if (h.livres === h.vagas) return 'livre';
  if (h.livres > 0) return 'parcial';
  if (h.ocupantes.some((o) => o.estado === 'novo')) return 'novo';
  if (h.ocupantes.every((o) => o.estado === 'pausa')) return 'pausa';
  return 'cheio';
}

// Primeiro nome de cada aluno da agenda; quem divide o primeiro nome ganha a inicial do sobrenome.
const curtosDaAgenda = () => nomesCurtos([...new Map(dados.agenda.horarios.flatMap((h) => h.ocupantes).map((o) => [o.id, o])).values()]);

function mapaDaSemana() {
  const ag = dados.agenda;
  const curtos = curtosDaAgenda();
  const dias = ORDEM_DIAS.filter((d) => ag.horarios.some((h) => h.dia === d));
  const horas = [...new Set(ag.horarios.map((h) => h.hora))].sort();
  const porChave = new Map(ag.horarios.map((h) => [chaveHorario(h), h]));
  const celulas = [el('div'), ...dias.map((d) => el('div', { class: 'agenda-dia' }, DIAS_CURTOS[d]))];
  for (const hora of horas) {
    celulas.push(el('div', { class: 'agenda-hora' }, rotuloHora(hora)));
    for (const d of dias) {
      const h = porChave.get(`${d}-${hora}`);
      if (!h) {
        celulas.push(el('div', { class: 'celula fechada', 'aria-hidden': 'true' }));
        continue;
      }
      const k = chaveHorario(h);
      const estado = estadoDaCelula(h);
      const texto = textoDaCelula(h, curtos, { vagaSobrando: false });
      const nomes = h.ocupantes.map((o) => primeiro(o.nome) + (o.estado !== 'ativo' ? ` (${ESTADO_OCUPANTE[o.estado]})` : '')).join(', ');
      const descricao = h.compromisso ? `reservado para você: ${h.compromisso}${nomes ? `; aluno no horário: ${nomes}` : ''}`
        : estado === 'livre' ? 'livre'
        : nomes + (h.livres ? `, ${h.livres} ${h.livres === 1 ? 'vaga' : 'vagas'}` : '');
      celulas.push(el('button', {
        class: 'celula ' + estado, type: 'button', 'aria-pressed': String(horarioVisto === k),
        'aria-label': `${DIAS[d]} ${rotuloHora(hora)}: ${descricao}`,
        onclick: () => {
          horarioVisto = horarioVisto === k ? null : k;
          desenhar();
          if (horarioVisto) document.getElementById('detalhe-horario')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        },
      }, texto));
    }
  }
  const item = (classe, rotulo) => el('span', {}, el('i', { class: 'celula ' + classe, 'aria-hidden': 'true' }), rotulo);
  return [
    el('div', { class: 'agenda-grade', style: `grid-template-columns: 38px repeat(${dias.length}, minmax(0, 1fr))` }, celulas),
    el('div', { class: 'legenda' },
      item('livre', 'Livre'),
      dados.personal.agenda.vagas > 1 && item('parcial', 'Com vaga'),
      item('cheio', 'Ocupado'),
      item('pausa', 'Aluno em pausa'),
      item('novo', 'Aguardando confirmação'),
      ag.horarios.some((h) => h.compromisso) && item('compromisso', 'Seus compromissos'),
      dados.agenda.conflitos.length > 0 && item('conflito', 'Mais alunos que vagas')
    ),
  ];
}

// O que aparece ao tocar um horário: quem está lá (com atalho para trocar) e, se houver vaga, quem pode entrar.
function detalheDoHorario(h) {
  if (h.compromisso) return detalheDoCompromisso(h);
  const k = chaveHorario(h);
  const candidatos = dados.alunos
    .filter((a) => (a.status === 'ativo' || a.status === 'novo') && a.modalidade === 'presencial' && !a.horarios.some((x) => chaveHorario(x) === k))
    .sort((x, y) => x.horarios.length - y.horarios.length || x.nome.localeCompare(y.nome));
  const escolha = el('select', { id: 'colocarAluno' },
    el('option', { value: '', disabled: true, selected: true }, 'Escolha o aluno'),
    candidatos.map((a) => el('option', { value: String(a.id) }, a.nome + (a.horarios.length ? ` (hoje: ${resumoHorarios(a.horarios)})` : ' (sem horário)')))
  );
  return el('div', { class: 'cartao', id: 'detalhe-horario' },
    el('div', { class: 'linha entre' },
      el('h3', {}, `${DIAS[h.dia]}, ${rotuloHora(h.hora)}`),
      el('span', { class: 'chip ' + (h.livres ? 'lima' : 'neutro') }, h.livres ? (h.vagas > 1 ? `${h.livres} ${h.livres === 1 ? 'vaga' : 'vagas'}` : 'Livre') : 'Sem vaga')
    ),
    h.ocupantes.map((o) => {
      const a = dados.alunos.find((x) => x.id === o.id);
      return el('div', { class: 'linha entre' },
        el('div', { class: 'cresce' }, el('p', {}, o.nome), o.estado !== 'ativo' && el('p', { class: 'pequeno suave' }, maiuscula(ESTADO_OCUPANTE[o.estado]))),
        a && el('button', { class: 'botao claro menor', style: 'width: auto; padding: 0 14px', onclick: () => abrirHorarios(a) }, 'Trocar')
      );
    }),
    h.livres > 0 && candidatos.length > 0 && el('div', { class: 'campo' },
      el('label', { for: 'colocarAluno' }, 'Colocar um aluno neste horário'),
      escolha,
      el('button', {
        class: 'botao menor',
        onclick: () => {
          const a = dados.alunos.find((x) => x.id === Number(escolha.value));
          if (!a) return escolha.focus();
          agir(() => api(`alunos/${a.id}/horarios`, 'PUT', { horarios: [...a.horarios, h] }));
        },
      }, 'Colocar aqui')
    ),
    h.livres > 0 && el('p', { class: 'pequeno suave' }, 'Para um aluno novo, envie os horários livres: ele escolhe no link de convite.'),
    !h.ocupantes.length && blocoReservar(h)
  );
}

// Compromissos do personal: a lista inteira vai para o servidor a cada mudança.
const compromissosAtuais = () => (dados.personal.agenda?.compromissos || []).map(({ dia, hora, nome }) => ({ dia, hora, nome }));
const salvarCompromissos = (lista) => agir(() => api('conta/agenda/compromissos', 'PUT', { compromissos: lista }));

// Reservar um horário vazio para o personal (treino, outro local, indisponível). Pode repetir em outros dias na mesma hora.
function blocoReservar(h) {
  const outrosDias = ORDEM_DIAS.filter((d) => d !== h.dia && dados.agenda.horarios.some((x) => x.dia === d && x.hora === h.hora && !x.compromisso && !x.ocupantes.length));
  const nome = el('input', { id: 'nomeCompromisso', maxlength: '20', placeholder: 'Ex.: Meu treino', autocomplete: 'off' });
  const dias = new Set();
  return el('details', { class: 'reservar' },
    el('summary', {}, 'Reservar este horário para mim'),
    el('p', { class: 'pequeno suave' }, 'O horário sai dos vagos e do link de cadastro. O aluno não vê o nome do compromisso.'),
    el('div', { class: 'campo' },
      el('label', { for: 'nomeCompromisso' }, 'Nome do compromisso'),
      nome,
      el('div', { class: 'filtros' }, ['Meu treino', 'Indisponível', 'Outro local'].map((t) => el('button', { type: 'button', class: 'filtro', onclick: () => { nome.value = t; nome.focus(); } }, t)))
    ),
    outrosDias.length > 0 && el('div', { class: 'campo' },
      el('span', { class: 'rotulo-campo' }, `Repetir às ${rotuloHora(h.hora)} em outros dias`),
      el('div', { class: 'filtros' }, outrosDias.map((d) => el('button', {
        type: 'button', class: 'filtro', 'aria-pressed': 'false',
        onclick: (e) => { if (dias.has(d)) dias.delete(d); else dias.add(d); e.currentTarget.setAttribute('aria-pressed', String(dias.has(d))); },
      }, DIAS_CURTOS[d])))
    ),
    el('button', {
      class: 'botao menor',
      onclick: () => {
        const texto = nome.value.trim();
        if (!texto) { nome.focus(); return; }
        salvarCompromissos([...compromissosAtuais(), ...[h.dia, ...dias].map((dia) => ({ dia, hora: h.hora, nome: texto }))]);
      },
    }, 'Reservar para mim')
  );
}

// Horário reservado pelo personal: o nome, quem marcou o horário mesmo assim (conflito) e o botão para liberar.
function detalheDoCompromisso(h) {
  const k = chaveHorario(h);
  const iguais = compromissosAtuais().filter((c) => c.hora === h.hora && c.nome === h.compromisso && c.dia !== h.dia);
  return el('div', { class: 'cartao', id: 'detalhe-horario' },
    el('div', { class: 'linha entre' },
      el('h3', {}, `${DIAS[h.dia]}, ${rotuloHora(h.hora)}`),
      el('span', { class: 'chip compromisso' }, 'Reservado')
    ),
    el('p', {}, h.compromisso),
    h.ocupantes.length > 0 && [
      el('p', { class: 'pequeno', style: 'color: var(--coral-texto); font-weight: 600' }, 'Aluno que já treinava marcou este horário no cadastro. Troque o horário dele ou libere o compromisso.'),
      h.ocupantes.map((o) => {
        const a = dados.alunos.find((x) => x.id === o.id);
        return el('div', { class: 'linha entre' },
          el('p', { class: 'cresce' }, o.nome),
          a && el('button', { class: 'botao claro menor', style: 'width: auto; padding: 0 14px', onclick: () => abrirHorarios(a) }, 'Trocar')
        );
      }),
    ],
    el('button', { class: 'botao claro menor', onclick: () => salvarCompromissos(compromissosAtuais().filter((c) => chaveHorario(c) !== k)) }, 'Liberar este horário'),
    iguais.length > 0 && el('button', {
      class: 'link pequeno', style: 'align-self: flex-start',
      onclick: () => salvarCompromissos(compromissosAtuais().filter((c) => !(c.hora === h.hora && c.nome === h.compromisso))),
    }, `Liberar "${h.compromisso}" às ${rotuloHora(h.hora)} em todos os dias (${iguais.length + 1})`)
  );
}

// Ocupação da semana: quanto está cheio, em que dias e períodos, onde sobra espaço e quantas vagas estão presas por pausa.
function cartaoOcupacao() {
  const o = resumoOcupacao(dados.agenda, dados.personal.agenda);
  if (!o.vagas) return null;
  const barra = (rotulo, x, dica) => el('div', { class: 'barra-linha', title: dica || null },
    el('span', { class: 'barra-rotulo' }, rotulo),
    el('span', { class: 'barra', role: 'img', 'aria-label': `${rotulo}: ${x.pct}% ocupado, ${x.ocupadas} de ${x.vagas}` }, el('i', { style: `width: ${x.pct}%` })),
    el('span', { class: 'barra-valor' }, `${x.pct}%`, el('small', {}, ` ${x.ocupadas}/${x.vagas}`))
  );
  const umaVaga = dados.personal.agenda.vagas === 1;
  return el('div', { class: 'cartao', style: 'gap: 12px' },
    el('div', { class: 'linha entre' },
      el('h3', {}, 'Ocupação da semana'),
      el('strong', { class: 'ocupacao-numero' }, `${o.pct}%`)
    ),
    el('p', { class: 'pequeno suave', style: 'margin-top: -8px' }, `${o.ocupadas} de ${o.vagas} ${umaVaga ? 'horários ocupados' : 'vagas ocupadas'}. Seus compromissos não entram na conta.`),
    el('p', { class: 'pequeno', style: 'font-weight: 700' }, 'Por dia'),
    el('div', { class: 'barras' }, o.porDia.map((x) => barra(DIAS_CURTOS[x.dia], x, DIAS[x.dia]))),
    el('div', { class: 'linha entre' },
      el('p', { class: 'pequeno', style: 'font-weight: 700' }, 'Por período do dia'),
      el('button', { class: 'link pequeno', onclick: abrirFaixas }, 'Ajustar períodos')
    ),
    el('div', { class: 'barras' }, o.porFaixa.map((f) => barra(f.nome, f, `${rotuloHora(f.de)} às ${rotuloHora(f.ate)}`))),
    o.janelas.length > 0 && [
      el('p', { class: 'pequeno', style: 'font-weight: 700' }, 'Maiores janelas livres'),
      el('ul', { class: 'pequeno', style: 'margin: 0; padding-left: 18px' },
        o.janelas.map((j) => el('li', {}, `${DIAS_CURTOS[j.dia]}, ${rotuloHora(j.de)} às ${rotuloHora(j.ate)} · ${j.horarios} horários seguidos`))),
    ],
    o.pausa.horarios > 0 && el('p', { class: 'pequeno suave' },
      `${o.pausa.horarios} ${o.pausa.horarios === 1 ? 'vaga presa' : 'vagas presas'} por ${o.pausa.alunos} ${o.pausa.alunos === 1 ? 'aluno em pausa' : 'alunos em pausa'}.`)
  );
}

// ---------- Baixar minha semana: imagem, impressão e planilha ----------

// Cores das células na imagem: as mesmas do mapa (estilo.css), escritas aqui porque o canvas não lê variáveis do CSS.
const CORES_CELULA = {
  livre: ['#ddf6f0', '#00604f', '#b5e6da'],
  parcial: ['#c4ecdf', '#00604f', '#01c09e'],
  cheio: ['#0e3d37', '#ffffff', '#0e3d37'],
  pausa: ['#fff1dd', '#8a4b00', '#ffa53d'],
  novo: ['#ffffff', '#0f2a27', '#0b5a4e'],
  conflito: ['#ffe8df', '#a8391a', '#ff7a4d'],
  compromisso: ['#ece8f7', '#4a3d7a', '#b9addf'],
};
const ROTULO_ESTADO = { livre: 'Livre', parcial: 'Com vaga', cheio: 'Ocupado', pausa: 'Aluno em pausa', novo: 'Aguardando confirmação', compromisso: 'Seus compromissos', conflito: 'Mais alunos que vagas' };

// A semana no formato da grade: dias com atendimento, horas e o horário de cada célula.
function gradeDaSemana() {
  const ag = dados.agenda;
  const dias = ORDEM_DIAS.filter((d) => ag.horarios.some((h) => h.dia === d));
  const horas = [...new Set(ag.horarios.map((h) => h.hora))].sort();
  const porChave = new Map(ag.horarios.map((h) => [chaveHorario(h), h]));
  return { dias, horas, celula: (d, hora) => porChave.get(`${d}-${hora}`) };
}

function imagemDaSemana() {
  const { dias, horas, celula } = gradeDaSemana();
  const curtos = curtosDaAgenda();
  const esc = 2;
  const pad = 28, colHora = 64, colDia = 132, linha = 40, topo = 96;
  const estados = new Set();
  for (const hora of horas) for (const d of dias) { const h = celula(d, hora); if (h) estados.add(estadoDaCelula(h)); }
  const largura = pad * 2 + colHora + dias.length * colDia;
  const altura = topo + 30 + horas.length * linha + 24 + Math.ceil(estados.size / 4) * 24 + pad;
  const canvas = el('canvas', { width: String(largura * esc), height: String(altura * esc) });
  const c = canvas.getContext('2d');
  c.scale(esc, esc);
  const fonte = (peso, tam) => `${peso} ${tam}px Inter, system-ui, -apple-system, 'Segoe UI', sans-serif`;
  const retangulo = (x, y, w, h, r) => { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); };
  // Corta o texto com reticências para caber na largura.
  const caber = (t, max) => {
    if (c.measureText(t).width <= max) return t;
    while (t.length > 1 && c.measureText(t + '…').width > max) t = t.slice(0, -1);
    return t + '…';
  };
  c.fillStyle = '#f4f8f7';
  c.fillRect(0, 0, largura, altura);
  c.fillStyle = '#0f2a27';
  c.font = fonte(700, 22);
  c.textBaseline = 'alphabetic';
  c.fillText(caber(`Agenda da semana · ${P()}`, largura - pad * 2), pad, pad + 22);
  c.fillStyle = '#52645f';
  c.font = fonte(500, 13);
  const [ano, mes, dia] = String(dados.hoje).split('-');
  c.fillText(`Aulas de ${dados.personal.agenda.duracao} min · gerada em ${dia}/${mes}/${ano} pelo Renova.AI`, pad, pad + 46);
  c.textAlign = 'center';
  c.font = fonte(700, 13);
  dias.forEach((d, i) => c.fillText(DIAS[d], pad + colHora + i * colDia + colDia / 2, topo + 14));
  horas.forEach((hora, j) => {
    const y = topo + 30 + j * linha;
    c.textAlign = 'right';
    c.fillStyle = '#52645f';
    c.font = fonte(600, 13);
    c.fillText(rotuloHora(hora), pad + colHora - 10, y + linha / 2 + 4);
    dias.forEach((d, i) => {
      const x = pad + colHora + i * colDia + 2;
      const w = colDia - 4, h = linha - 4;
      const slot = celula(d, hora);
      if (!slot) {
        c.fillStyle = '#e6edeb';
        retangulo(x, y + 2, w, h, 8);
        c.fill();
        return;
      }
      const estado = estadoDaCelula(slot);
      const [fundo, tinta, borda] = CORES_CELULA[estado];
      c.fillStyle = fundo;
      retangulo(x, y + 2, w, h, 8);
      c.fill();
      c.strokeStyle = borda;
      c.lineWidth = 1.5;
      c.setLineDash(estado === 'pausa' || estado === 'novo' ? [4, 3] : []);
      c.stroke();
      c.setLineDash([]);
      c.fillStyle = tinta;
      c.textAlign = 'center';
      c.font = fonte(600, 12);
      c.fillText(caber(textoDaCelula(slot, curtos), w - 10), x + w / 2, y + 2 + h / 2 + 4);
    });
  });
  // Legenda: só os estados que aparecem na grade.
  let lx = pad, ly = topo + 30 + horas.length * linha + 24;
  c.textAlign = 'left';
  c.font = fonte(500, 12);
  for (const estado of Object.keys(ROTULO_ESTADO).filter((e) => estados.has(e))) {
    const texto = ROTULO_ESTADO[estado];
    const passo = 22 + c.measureText(texto).width + 18;
    if (lx + passo > largura - pad) { lx = pad; ly += 24; }
    const [fundo, , borda] = CORES_CELULA[estado];
    c.fillStyle = fundo;
    retangulo(lx, ly - 11, 14, 14, 4);
    c.fill();
    c.strokeStyle = borda;
    c.stroke();
    c.fillStyle = '#52645f';
    c.fillText(texto, lx + 20, ly);
    lx += passo;
  }
  return canvas;
}

function baixarArquivo(blob, nome) {
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: nome });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// No celular abre o compartilhar do sistema (WhatsApp, Galeria, Drive); no computador, baixa a imagem.
function compartilharImagemDaSemana() {
  imagemDaSemana().toBlob(async (blob) => {
    if (!blob) return;
    const nome = `agenda-da-semana-${dados.hoje}.png`;
    const arquivo = new File([blob], nome, { type: 'image/png' });
    if (navigator.canShare?.({ files: [arquivo] })) {
      try {
        await navigator.share({ files: [arquivo], title: 'Agenda da semana' });
        return;
      } catch (e) {
        if (e.name === 'AbortError') return;
      }
    }
    baixarArquivo(blob, nome);
  }, 'image/png');
}

// Impressão: só a imagem da grade, numa folha A4 deitada (estilo.css, "imprimindo-semana").
function imprimirSemana() {
  document.getElementById('impressao-semana')?.remove();
  const img = el('img', { alt: 'Agenda da semana', src: imagemDaSemana().toDataURL('image/png') });
  const caixa = el('div', { id: 'impressao-semana' }, img);
  document.body.append(caixa);
  document.body.classList.add('imprimindo-semana');
  const limpar = () => { document.body.classList.remove('imprimindo-semana'); caixa.remove(); window.removeEventListener('afterprint', limpar); };
  window.addEventListener('afterprint', limpar);
  const imprimir = () => { window.print(); setTimeout(limpar, 1000); };
  if (img.complete) imprimir();
  else img.onload = imprimir;
}

// Planilha: uma linha por horário e uma coluna por dia, com ";" como o Excel em português espera.
function baixarPlanilhaDaSemana() {
  const { dias, horas, celula } = gradeDaSemana();
  const campo = (v) => (/[";\r\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);
  const texto = (h) => {
    if (!h) return '';
    const nomes = h.ocupantes.map((o) => o.nome.trim() + (o.estado !== 'ativo' ? ` (${ESTADO_OCUPANTE[o.estado]})` : '')).join(' / ');
    if (h.compromisso) return h.compromisso + (nomes ? ` (aluno no horário: ${nomes})` : '');
    if (!nomes) return 'livre';
    return nomes + (h.livres > 0 ? ` · ${h.livres} ${h.livres === 1 ? 'vaga' : 'vagas'}` : '');
  };
  const linhas = [['Horário', ...dias.map((d) => DIAS[d])], ...horas.map((hora) => [hora, ...dias.map((d) => texto(celula(d, hora)))])];
  const csv = '﻿' + linhas.map((l) => l.map(campo).join(';')).join('\r\n') + '\r\n';
  baixarArquivo(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `agenda-da-semana-${dados.hoje}.csv`);
}

// Períodos do dia do cartão de ocupação (ex.: Manhã até 12h). O último vai até o fim do dia.
function abrirFaixas() {
  erro = '';
  folha = { tipo: 'faixas', rascunho: faixasDa(dados.personal.agenda).map((f) => ({ ...f })) };
  desenhar();
}

function folhaFaixas() {
  const r = folha.rascunho;
  const opcoes = [];
  for (let m = 30; m < 24 * 60; m += 30) opcoes.push(paraHora(m));
  return [
    el('h2', {}, 'Períodos do dia'),
    el('p', { class: 'suave' }, 'Usados no cartão de ocupação. Cada período começa onde o anterior termina; o último vai até o fim do dia.'),
    erro && el('p', { class: 'erro', role: 'alert' }, erro),
    r.map((f, i) => {
      const ultimo = i === r.length - 1;
      return el('div', { class: 'periodo faixa' },
        el('input', { value: f.nome, maxlength: '20', 'aria-label': `Nome do período ${i + 1}`, oninput: (e) => { f.nome = e.target.value; } }),
        el('span', { class: 'suave pequeno' }, 'até'),
        ultimo
          ? el('span', { class: 'pequeno' }, 'o fim do dia')
          : el('select', { 'aria-label': `Fim do período ${i + 1}`, onchange: (e) => { f.ate = e.target.value; } },
            [...new Set([...opcoes, f.ate])].sort().map((h) => el('option', { value: h, selected: h === f.ate }, h))),
        el('button', {
          type: 'button', class: 'icone-botao', 'aria-label': `Tirar o período ${i + 1}`, disabled: r.length <= 2,
          onclick: () => { r.splice(i, 1); r[r.length - 1].ate = '24:00'; desenhar(); },
        }, '×')
      );
    }),
    r.length < 6 && el('button', {
      type: 'button', class: 'link pequeno', style: 'align-self: flex-start',
      onclick: () => {
        const antes = r.length > 1 ? minutos(r[r.length - 2].ate) : 0;
        r[r.length - 1].ate = paraHora(Math.min(antes + 4 * 60, 23 * 60 + 30));
        r.push({ nome: '', ate: '24:00' });
        desenhar();
      },
    }, '+ Outro período'),
    el('button', {
      class: 'botao',
      onclick: () => agirNaFolha(async () => {
        await api('conta/agenda/faixas', 'PUT', { faixas: r });
        folha = null;
      }),
    }, 'Salvar'),
    el('button', { class: 'link pequeno', onclick: () => { folha.rascunho = FAIXAS_PADRAO.map((f) => ({ ...f })); desenhar(); } }, 'Voltar ao padrão (manhã, almoço, tarde e noite)'),
    el('button', { class: 'link', onclick: fecharFolha }, 'Cancelar'),
  ];
}

// Horários vagos dia a dia: a consulta rápida do personal.
function listaDeVagos() {
  const livres = livresDaSemana();
  const dias = ORDEM_DIAS.filter((d) => livres.some((h) => h.dia === d));
  if (!dias.length) return el('p', { class: 'suave' }, 'Nenhum horário vago. Sua agenda está cheia.');
  return el('div', { class: 'vagos' },
    dias.map((d) => el('div', { class: 'vagos-dia' },
      el('strong', {}, DIAS_CURTOS[d]),
      el('div', { class: 'vagos-horas' },
        livres.filter((h) => h.dia === d).map((h) => el('button', {
          type: 'button', class: 'chip lima', 'aria-label': `${DIAS[d]} ${rotuloHora(h.hora)}, vago`,
          onclick: () => {
            horarioVisto = chaveHorario(h);
            desenhar();
            document.getElementById('detalhe-horario')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
          },
        }, rotuloHora(h.hora) + (h.vagas > 1 ? ` · ${h.livres}` : '')))
      )
    ))
  );
}

function abaAgenda() {
  const ag = dados.agenda;
  if (!ag && dados.personal.usaAgenda === false) {
    return [
      el('div', { class: 'coluna', style: 'gap: 8px' },
        el('h2', {}, 'Agenda desligada'),
        el('p', { class: 'suave' }, 'Você escolheu não usar a agenda. O link de cadastro não pede horário aos alunos.')
      ),
      el('div', { class: 'cartao', style: 'gap: 10px' },
        el('p', {}, 'Com a agenda ligada, você vê a qualquer momento seus horários vagos, envia os vagos para quem quer contratar e o aluno informa o horário dele no cadastro.')
      ),
      dados.personal.agenda
        ? el('button', { class: 'botao', onclick: () => usarAgenda(true) }, 'Voltar a usar a agenda')
        : el('button', { class: 'botao', onclick: abrirConfigAgenda }, 'Montar minha agenda'),
      dados.personal.agenda && el('button', { class: 'botao claro', onclick: abrirConfigAgenda }, 'Ajustar horários e ligar a agenda'),
    ];
  }
  if (!ag) {
    return [
      el('div', { class: 'coluna', style: 'gap: 8px' },
        el('h2', {}, 'Saiba na hora quais horários estão livres'),
        el('p', { class: 'suave' }, 'Informe os dias e horários em que você atende. O Renova.AI monta o mapa da semana com quem treina em cada horário e o que está vago.')
      ),
      el('div', { class: 'cartao', style: 'gap: 10px' },
        ['Você consulta a qualquer momento os horários vagos da semana e envia para quem quer contratar em um toque.',
          'No link de cadastro, o aluno novo escolhe entre os horários vagos e quem já treina marca os horários dele. O horário é obrigatório.',
          'Você também coloca ou troca o horário de qualquer aluno quando quiser.',
        ].map((t, i) => el('div', { class: 'linha topo', style: 'gap: 10px' }, el('span', { class: 'etapa-num', 'aria-hidden': 'true' }, String(i + 1)), el('p', { class: 'cresce' }, t)))
      ),
      el('button', { class: 'botao', onclick: abrirConfigAgenda }, 'Montar minha agenda'),
    ];
  }
  const visto = horarioVisto && ag.horarios.find((h) => chaveHorario(h) === horarioVisto);
  const copiarBotao = el('button', {
    class: 'botao claro menor',
    onclick: async () => { copiarBotao.textContent = (await copiar(mensagemLivres())) ? 'Copiado' : 'Não consegui copiar'; },
  }, 'Copiar mensagem');
  const fora = ag.fora.flatMap((h) => h.ocupantes.map((o) => ({ ...o, h })));
  return [
    el('div', { class: 'cartao escuro' },
      el('p', { class: 'suave' }, 'Horários vagos na semana'),
      el('p', { class: 'grande' }, String(ag.livres)),
      el('p', { class: 'pequeno suave' }, ag.livres
        ? `${ag.vagas - ag.livres} de ${ag.vagas} ${dados.personal.agenda.vagas > 1 ? 'vagas' : 'horários'} ocupados.`
        : 'Agenda cheia. Todos os horários estão ocupados.'),
      ag.livres > 0 && el('a', { class: 'botao lima menor', href: 'https://wa.me/?text=' + encodeURIComponent(mensagemLivres()), target: '_blank', rel: 'noopener' }, 'Enviar horários vagos no WhatsApp'),
      ag.livres > 0 && copiarBotao
    ),
    cartaoOcupacao(),
    el('div', { class: 'cartao', style: 'gap: 10px' },
      el('h3', {}, 'Horários vagos'),
      listaDeVagos()
    ),
    ag.conflitos.length > 0 && el('div', { class: 'cartao alerta-saude' },
      el('h3', {}, 'Mais alunos que vagas'),
      el('p', { class: 'pequeno' }, 'Um aluno que já treinava marcou no cadastro um horário que estava ocupado ou reservado para você. Confira e troque quem precisar.'),
      ag.conflitos.map((c) => el('div', { class: 'coluna', style: 'gap: 6px' },
        el('p', { style: 'font-weight: 600' }, `${DIAS[c.dia]}, ${rotuloHora(c.hora)}`),
        c.ocupantes.map((o) => {
          const a = dados.alunos.find((x) => x.id === o.id);
          return el('div', { class: 'linha entre' },
            el('p', { class: 'cresce pequeno' }, o.nome + (o.estado === 'novo' ? ' (cadastro novo)' : '')),
            a && el('button', { class: 'botao claro menor', style: 'width: auto; padding: 0 14px', onclick: () => abrirHorarios(a) }, 'Trocar')
          );
        })
      ))
    ),
    fora.length > 0 && el('div', { class: 'cartao alerta-saude' },
      el('h3', {}, 'Fora da sua agenda'),
      el('p', { class: 'pequeno' }, 'Estes alunos têm horário em um período que você não atende mais. Troque o horário deles.'),
      fora.map((o) => {
        const a = dados.alunos.find((x) => x.id === o.id);
        return el('div', { class: 'linha entre' },
          el('p', { class: 'cresce' }, `${o.nome} · ${DIAS_CURTOS[o.h.dia]} ${rotuloHora(o.h.hora)}`),
          a && el('button', { class: 'botao claro menor', style: 'width: auto; padding: 0 14px', onclick: () => abrirHorarios(a) }, 'Trocar')
        );
      })
    ),
    ag.semHorario.length > 0 && el('div', { class: 'cartao' },
      el('h3', {}, `Alunos sem horário (${ag.semHorario.length})`),
      el('p', { class: 'pequeno suave' }, 'Alunos cadastrados antes da agenda. Toque no nome e marque o horário de cada um uma vez; a partir daí, os vagos ficam certos.'),
      el('div', { class: 'filtros' },
        ag.semHorario.map((s) => {
          const a = dados.alunos.find((x) => x.id === s.id);
          return el('button', { class: 'filtro', onclick: () => a && abrirHorarios(a) }, '+ ' + s.nome);
        })
      )
    ),
    el('div', { class: 'cartao', style: 'gap: 10px; padding: 14px' },
      el('div', { class: 'linha entre' }, el('h3', {}, 'Sua semana'), el('span', { class: 'pequeno suave' }, `Aulas de ${dados.personal.agenda.duracao} min`)),
      el('p', { class: 'pequeno suave' }, 'Toque em um horário para ver quem está nele, colocar um aluno ou reservar o horário para você.'),
      mapaDaSemana()
    ),
    visto && detalheDoHorario(visto),
    el('div', { class: 'cartao', style: 'gap: 10px' },
      el('h3', {}, 'Baixar minha semana'),
      el('p', { class: 'pequeno suave' }, 'A grade com os nomes dos alunos e seus compromissos, para guardar, imprimir ou abrir no Excel.'),
      el('div', { class: 'coluna', style: 'gap: 8px' },
        el('button', { class: 'botao claro menor', onclick: compartilharImagemDaSemana }, 'Imagem (salvar ou compartilhar)'),
        el('button', { class: 'botao claro menor', onclick: imprimirSemana }, 'Imprimir ou salvar em PDF'),
        el('button', { class: 'botao claro menor', onclick: baixarPlanilhaDaSemana }, 'Planilha (Excel ou Google Planilhas)')
      )
    ),
    el('button', { class: 'botao claro', onclick: abrirConfigAgenda }, 'Ajustar dias e horários de atendimento'),
    temOnline() && el('p', { class: 'pequeno suave centro' }, (() => {
      const n = dados.alunos.filter((a) => a.modalidade === 'online' && a.status !== 'inativo').length;
      return `${n} ${n === 1 ? 'aluno online não entra' : 'alunos online não entram'} na agenda: online não tem horário com você.`;
    })()),
    el('p', { class: 'pequeno suave centro' }, 'No link de cadastro, o horário é obrigatório para o aluno presencial: o novo escolhe entre os vagos e quem já treina marca os seus.'),
  ];
}

// Turnos da lista de horários de atendimento: [nome, de, até] em minutos do dia.
const TURNOS = [['Manhã', 5 * 60, 12 * 60], ['Tarde', 12 * 60, 18 * 60], ['Noite', 18 * 60, 24 * 60], ['Madrugada', 0, 5 * 60]];

// Configuração: dias, períodos, duração da aula e alunos por horário. O rascunho fica na janela até salvar.
const PADRAO_AGENDA = () => ({
  duracao: 60, vagas: 1,
  dias: Object.fromEntries([1, 2, 3, 4, 5].map((d) => [d, [['06:00', '12:00'], ['16:00', '21:00']]])),
});

// Um dia é "em sequência" (períodos divididos pela duração da aula) ou "horários quebrados" (cada aula com o seu início).
// Dia antigo com os dois juntos abre como horários quebrados, com os mesmos horários.
function abrirConfigAgenda() {
  erro = '';
  const r = JSON.parse(JSON.stringify(dados.personal.agenda || PADRAO_AGENDA()));
  r.dias = r.dias || {};
  for (const d of Object.keys(r.avulsos || {})) {
    if (r.dias[d]?.length && r.avulsos[d]?.length) {
      r.avulsos[d] = horariosDoDia(r, Number(d)).map((h) => h.hora);
      delete r.dias[d];
    }
  }
  folha = { tipo: 'agenda', rascunho: r, nova: !dados.personal.agenda };
  desenhar();
}

const quebradoNoDia = (r, dia) => (r.avulsos?.[dia]?.length || 0) > 0;
const atendeNoDia = (r, dia) => (r.dias[dia]?.length || 0) > 0 || quebradoNoDia(r, dia);
// "Terça: a aula das 7h30…" vira "A aula das 7h30…" dentro do cartão do dia.
const semNomeDoDia = (msg, dia) => {
  const t = msg.startsWith(DIAS[dia] + ': ') ? msg.slice(DIAS[dia].length + 2) : msg;
  return t.charAt(0).toUpperCase() + t.slice(1);
};

function folhaConfigAgenda() {
  const r = folha.rascunho;
  const { problemas } = problemasDaAgenda(r);
  const problemaDoDia = (dia) => problemas.find((x) => x.dia === dia);
  // Qualquer mudança redesenha a janela (a rolagem é mantida): contagem, erros e aviso ficam sempre em dia.
  const alterou = () => { folha.afetados = null; folha.avisoModo = null; erro = ''; desenhar(); };
  const copiaDe = (lista) => lista.map((p) => [...p]);
  const ultimoDia = () => ORDEM_DIAS.filter((d) => atendeNoDia(r, d)).pop();
  const n = horariosDaGrade(r).length;
  // Lista própria em 24 horas, separada por turno. O relógio nativo do celular (type="time") muda de aparelho
  // para aparelho: em uns aparece AM/PM, em outros as horas da manhã ficam no círculo de dentro do mostrador,
  // e o personal achava que só existiam horários a partir das 12h.
  // Nos horários quebrados o passo é de 5 min: a aula começa na hora exata que o personal escolher.
  const hora = (lista, i, rotulo, passo = 15) => el('select', {
    'aria-label': rotulo, required: true,
    onchange: (e) => { lista[i] = e.target.value; alterou(); },
  }, TURNOS.map(([nome, de, ate]) => {
    const opcoes = [];
    for (let m = de; m < ate; m += passo) opcoes.push(paraHora(m));
    // Horário salvo fora da lista (ex.: 06:10, digitado no relógio antigo) continua aparecendo.
    if (lista[i] && !opcoes.includes(lista[i]) && minutos(lista[i]) >= de && minutos(lista[i]) < ate) opcoes.push(lista[i]);
    return el('optgroup', { label: nome }, opcoes.sort().map((h) => el('option', { value: h, selected: h === lista[i] }, h)));
  }));
  const proximo = (lista) => {
    const fim = lista.length ? minutos(lista[lista.length - 1][1]) : 6 * 60;
    const ini = Math.min(fim + 60, 20 * 60);
    return [paraHora(ini), paraHora(Math.min(ini + 3 * 60, 23 * 60))];
  };
  // Próxima aula sugerida: logo depois da última do dia.
  const proximaAula = (horas) => {
    const ultima = [...horas].sort().pop();
    return ultima ? paraHora(Math.min(minutos(ultima) + r.duracao, 23 * 60)) : '07:00';
  };
  const mudarModo = (dia, quebrado) => {
    if (quebrado === quebradoNoDia(r, dia)) return;
    if (quebrado) {
      const horas = horariosDoDia(r, dia).map((h) => h.hora);
      r.avulsos = r.avulsos || {};
      r.avulsos[dia] = horas.length ? horas : ['07:00'];
      delete r.dias[dia];
      return alterou();
    }
    const periodos = periodosDosHorarios(r.avulsos[dia], r.duracao);
    if (!periodos) {
      folha.avisoModo = { dia, msg: 'Esses horários não cabem em até 4 períodos seguidos. Tire algumas aulas e tente de novo.' };
      return desenhar();
    }
    r.dias[dia] = periodos;
    delete r.avulsos[dia];
    alterou();
  };
  const linhaDia = (dia) => {
    const periodos = r.dias[dia] || [];
    const quebrado = quebradoNoDia(r, dia);
    const aulas = r.avulsos?.[dia] || [];
    const atende = atendeNoDia(r, dia);
    const problema = problemaDoDia(dia);
    const aviso = folha.avisoModo?.dia === dia ? folha.avisoModo.msg : null;
    return el('div', { class: 'agenda-config-dia' + (problema ? ' com-erro' : ''), id: `config-dia-${dia}` },
      el('div', { class: 'linha entre' },
        el('strong', {}, DIAS[dia]),
        el('div', { class: 'filtros' },
          [[true, 'Atende'], [false, 'Folga']].map(([valor, rotulo]) => el('button', {
            type: 'button', class: 'filtro', 'aria-pressed': String(atende === valor),
            onclick: () => {
              if (valor === atende) return;
              if (valor) {
                const base = ultimoDia();
                if (base != null && quebradoNoDia(r, base)) { r.avulsos[dia] = [...r.avulsos[base]]; }
                else r.dias[dia] = copiaDe(base != null ? r.dias[base] : [['06:00', '12:00']]);
              } else { delete r.dias[dia]; if (r.avulsos) delete r.avulsos[dia]; }
              alterou();
            },
          }, rotulo))
        )
      ),
      atende && el('div', { class: 'modo-dia', role: 'group', 'aria-label': `Como são as aulas de ${DIAS[dia]}` },
        [[false, 'Aulas em sequência'], [true, 'Horários quebrados']].map(([valor, rotulo]) => el('button', {
          type: 'button', class: 'filtro', 'aria-pressed': String(quebrado === valor), onclick: () => mudarModo(dia, valor),
        }, rotulo))
      ),
      atende && el('p', { class: 'pequeno suave', style: 'margin: 0' }, quebrado
        ? `Escolha o início de cada aula (de ${r.duracao} min). Serve para horários quebrados ou locais diferentes.`
        : `Início e fim do atendimento: as aulas saem a cada ${r.duracao} min.`),
      atende && !quebrado && periodos.map((p, i) => el('div', { class: 'periodo' },
        hora(p, 0, `${DIAS[dia]}, início do período ${i + 1}`),
        el('span', { class: 'suave pequeno' }, 'às'),
        hora(p, 1, `${DIAS[dia]}, fim do período ${i + 1}`),
        el('button', {
          type: 'button', class: 'icone-botao', 'aria-label': `Tirar o período ${i + 1} de ${DIAS[dia]}`,
          onclick: () => { periodos.splice(i, 1); if (!periodos.length) delete r.dias[dia]; alterou(); },
        }, '×')
      )),
      atende && !quebrado && periodos.length < MAX_PERIODOS && el('button', {
        type: 'button', class: 'link pequeno', style: 'align-self: flex-start',
        onclick: () => { r.dias[dia] = periodos; periodos.push(proximo(periodos)); alterou(); },
      }, '+ Outro período (ex.: tarde ou noite)'),
      atende && quebrado && aulas.map((h, i) => el('div', { class: 'periodo avulso' },
        hora(aulas, i, `${DIAS[dia]}, início da aula ${i + 1}`, 5),
        el('span', { class: 'suave pequeno' }, `até ${rotuloHora(paraHora(Math.min(minutos(h) + r.duracao, 24 * 60)))}`),
        el('button', {
          type: 'button', class: 'icone-botao', 'aria-label': `Tirar a aula ${i + 1} de ${DIAS[dia]}`,
          onclick: () => { aulas.splice(i, 1); if (!aulas.length) delete r.avulsos[dia]; alterou(); },
        }, '×')
      )),
      atende && quebrado && aulas.length < MAX_AVULSOS && el('button', {
        type: 'button', class: 'link pequeno', style: 'align-self: flex-start',
        onclick: () => { aulas.push(proximaAula(aulas)); alterou(); },
      }, '+ Outra aula'),
      problema && el('p', { class: 'erro-dia', role: 'alert' }, semNomeDoDia(problema.msg, dia)),
      aviso && el('p', { class: 'erro-dia', role: 'alert' }, aviso)
    );
  };
  const duracao = el('select', { id: 'agDuracao', onchange: (e) => { r.duracao = Number(e.target.value); alterou(); } },
    DURACOES.map((m) => el('option', { value: String(m), selected: r.duracao === m }, `${m} min`)));
  // Salvar com problema: não vai ao servidor; leva o personal até o primeiro dia com erro.
  const irParaProblema = () => {
    const p = problemas[0];
    const alvo = p?.dia != null ? document.getElementById(`config-dia-${p.dia}`) : document.getElementById('agDuracao');
    alvo?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    alvo?.querySelector('select, button')?.focus({ preventScroll: true });
  };
  return [
    folha.primeira && el('p', { class: 'aviso' }, 'Antes de começar: configure seus horários de atendimento. Com eles, você vê a qualquer momento seus horários vagos, e o aluno informa o horário dele no link de cadastro.'),
    el('h2', {}, folha.nova ? 'Seus horários de atendimento' : 'Dias e horários de atendimento'),
    el('p', { class: 'suave' }, 'Para cada dia, escolha se as aulas são em sequência (início e fim do atendimento) ou em horários quebrados (o início de cada aula). Nenhum horário fora disso pode ser usado, nem por você nem pelo aluno no cadastro.'),
    el('div', { class: 'dupla' },
      el('div', { class: 'campo' }, el('label', { for: 'agDuracao' }, 'Duração da aula'), duracao),
      el('div', { class: 'campo' },
        el('span', { class: 'rotulo-campo' }, 'Alunos por horário'),
        el('div', { class: 'contador' },
          el('button', { type: 'button', class: 'icone-botao', 'aria-label': 'Menos um aluno por horário', onclick: () => { r.vagas = Math.max(1, r.vagas - 1); alterou(); } }, '−'),
          el('strong', {}, String(r.vagas)),
          el('button', { type: 'button', class: 'icone-botao', 'aria-label': 'Mais um aluno por horário', onclick: () => { r.vagas = Math.min(20, r.vagas + 1); alterou(); } }, '+')
        )
      )
    ),
    el('p', { class: 'pequeno suave', style: 'margin-top: -4px' }, '1 para aula individual. Use mais se você atende em dupla ou grupo no mesmo horário.'),
    el('div', {}, ORDEM_DIAS.map(linhaDia)),
    atendeNoDia(r, 1) && el('button', {
      type: 'button', class: 'link pequeno', style: 'align-self: flex-start',
      onclick: () => {
        [2, 3, 4, 5].forEach((d) => {
          if (r.dias[1]?.length) r.dias[d] = copiaDe(r.dias[1]); else delete r.dias[d];
          if (quebradoNoDia(r, 1)) r.avulsos[d] = [...r.avulsos[1]]; else if (r.avulsos) delete r.avulsos[d];
        });
        alterou();
      },
    }, 'Repetir os horários de segunda de terça a sexta'),
    el('p', { class: 'aviso', 'aria-live': 'polite' }, n
      ? `Sua semana fica com ${n} ${n === 1 ? 'horário' : 'horários'} de ${r.duracao} min${r.vagas > 1 ? ` e ${n * r.vagas} vagas` : ''}.`
      : 'Ligue pelo menos um dia de atendimento.'),
    avisoForaDaGrade(),
    // Problemas e erros do servidor ficam aqui, junto do botão, e não no topo da janela.
    problemas.length > 0 && el('div', { class: 'cartao alerta-saude', id: 'problemas-agenda', role: 'alert' },
      el('p', { style: 'font-weight: 700; margin: 0' }, problemas.length === 1 ? 'Corrija antes de salvar:' : `Corrija ${problemas.length} pontos antes de salvar:`),
      el('ul', { class: 'pequeno', style: 'margin: 0; padding-left: 18px' },
        problemas.map((p) => el('li', {}, p.dia != null
          ? el('button', { type: 'button', class: 'link pequeno', style: 'text-align: left', onclick: () => document.getElementById(`config-dia-${p.dia}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }) }, p.msg)
          : p.msg)))
    ),
    erro && el('p', { class: 'erro', role: 'alert' }, erro),
    el('button', {
      class: 'botao',
      hidden: !!folha.afetados,
      'aria-disabled': problemas.length ? 'true' : null,
      onclick: () => (problemas.length ? irParaProblema() : salvarAgenda(false)),
    }, folha.nova ? 'Salvar meus horários' : 'Salvar'),
    folha.primeira
      ? [
          el('button', { class: 'link', onclick: () => usarAgenda(false) }, 'Não uso agenda'),
          el('p', { class: 'pequeno suave centro' }, 'Só quer controlar mensalidades? Escolha "Não uso agenda": o link de cadastro não pede horário. Dá para ligar a agenda depois, na aba Agenda.'),
        ]
      : el('button', { class: 'link', onclick: fecharFolha }, 'Cancelar'),
    !folha.primeira && dados.personal.usaAgenda && el('button', {
      class: 'link pequeno', style: 'color: var(--suave)',
      onclick: () => {
        if (confirm('Parar de usar a agenda? O link de cadastro deixa de pedir horário e a aba Agenda fica desligada. Seus horários de atendimento ficam guardados para quando quiser voltar.')) usarAgenda(false);
      },
    }, 'Não usar mais a agenda'),
  ];
}

// Liga ou desliga a agenda ("Não uso agenda"). A grade fica guardada.
async function usarAgenda(usa) {
  erro = '';
  try {
    await api('conta/agenda/uso', 'PUT', { usa });
    folha = null;
    if (!usa) aba = 'inicio';
    await carregar();
  } catch (e) {
    erro = e.message;
  }
  desenhar();
}

// Se a nova grade deixa algum aluno fora do atendimento, o servidor devolve quem é; o personal confirma
// (esses horários saem e o aluno volta para "sem horário") ou volta para ajustar a grade.
async function salvarAgenda(tirarForaDaGrade) {
  const r = folha.rascunho;
  erro = '';
  try {
    await api('conta/agenda', 'PUT', { ...r, tirarForaDaGrade });
    aba = folha.primeira ? 'inicio' : 'agenda';
    folha = null;
    await carregar();
  } catch (e) {
    if (e.dados?.codigo === 'fora_da_grade') {
      folha.afetados = { alunos: e.dados.afetados || [], compromissos: e.dados.compromissos || [] };
      desenhar();
      document.getElementById('fora-da-grade')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    erro = e.message;
  }
  desenhar();
  mostrarErro();
}

function avisoForaDaGrade() {
  if (!folha.afetados) return null;
  const { alunos, compromissos } = folha.afetados;
  return el('div', { class: 'cartao alerta-saude', id: 'fora-da-grade' },
    el('h3', {}, 'Horários fora do novo atendimento'),
    alunos.length > 0 && [
      el('p', { class: 'pequeno' }, 'Horários fora do atendimento não podem ser usados. Se salvar, estes alunos perdem os horários abaixo (quem ficar sem nenhum vai para "Alunos sem horário"):'),
      el('ul', { class: 'pequeno', style: 'margin: 0; padding-left: 18px' },
        alunos.map((a) => el('li', {}, `${a.nome}: ${resumoHorarios(a.horarios)}`))),
    ],
    compromissos.length > 0 && [
      el('p', { class: 'pequeno' }, 'Estes compromissos seus também saem:'),
      el('ul', { class: 'pequeno', style: 'margin: 0; padding-left: 18px' },
        compromissos.map((c) => el('li', {}, `${c.nome}: ${DIAS_CURTOS[c.dia]} ${rotuloHora(c.hora)}`))),
    ],
    el('button', { class: 'botao menor', onclick: () => salvarAgenda(true) }, 'Salvar e tirar esses horários'),
    el('button', { class: 'link', onclick: () => { folha.afetados = null; desenhar(); } }, 'Voltar e ajustar o atendimento')
  );
}

// Horários fixos de um aluno: escolhe tocando nos horários da semana. Os ocupados mostram quem está lá.
function abrirHorarios(a) {
  erro = '';
  // Só valem horários dentro do atendimento.
  const naGrade = new Set(dados.agenda.horarios.map(chaveHorario));
  folha = { tipo: 'horarios', id: a.id, escolhidos: new Set(a.horarios.map(chaveHorario).filter((k) => naGrade.has(k))), voltar: folha?.tipo === 'aluno' };
  desenhar();
}

function folhaHorarios() {
  const a = alunoDaFolha();
  const ag = dados.agenda;
  const esc = folha.escolhidos;
  const tocar = (k) => {
    erro = '';
    if (esc.has(k)) esc.delete(k);
    else if (esc.size >= 14) erro = 'No máximo 14 horários por aluno.';
    else esc.add(k);
    desenhar();
  };
  const botao = (h, outros) => {
    const k = chaveHorario(h);
    const marcado = esc.has(k);
    const cheio = outros.length >= h.vagas;
    const sub = marcado ? primeiro(a.nome) : h.compromisso ? h.compromisso : cheio ? outros.map((o) => primeiro(o.nome)).join(', ') : outros.length ? `${h.vagas - outros.length} ${h.vagas - outros.length === 1 ? 'vaga' : 'vagas'}` : 'livre';
    return el('button', {
      type: 'button', class: 'hora', 'aria-pressed': String(marcado), disabled: cheio && !marcado,
      'aria-label': `${DIAS[h.dia]} ${rotuloHora(h.hora)}: ${h.compromisso && !marcado ? 'reservado para você, ' + sub : cheio && !marcado ? 'ocupado por ' + sub : sub}`,
      onclick: () => tocar(k),
    }, el('span', {}, rotuloHora(h.hora)), el('span', { class: 'hora-sub' }, sub));
  };
  const dias = ORDEM_DIAS.filter((d) => ag.horarios.some((h) => h.dia === d));
  const escolhidos = [...esc].map(deChave);
  return [
    el('h2', {}, (folha.recemCadastrado ? 'Agora, os horários de ' : 'Horários de ') + primeiro(a.nome)),
    el('p', { class: 'suave' }, 'Toque nos horários em que o aluno treina toda semana. Os cinza já estão ocupados ou reservados para você.'),
    erro && el('p', { class: 'erro', role: 'alert' }, erro),
    dias.map((d) => el('div', { class: 'coluna', style: 'gap: 6px' },
      el('p', { class: 'pequeno', style: 'font-weight: 700' }, DIAS[d]),
      el('div', { class: 'horas' }, ag.horarios.filter((h) => h.dia === d).map((h) => botao(h, h.ocupantes.filter((o) => o.id !== a.id))))
    )),
    el('p', { class: 'aviso' }, escolhidos.length ? 'Treina ' + resumoHorarios(escolhidos) : 'Nenhum horário escolhido.'),
    el('button', {
      class: 'botao',
      onclick: () => agirNaFolha(async () => {
        await api(`alunos/${a.id}/horarios`, 'PUT', { horarios: escolhidos });
        folha = folha.voltar ? { tipo: 'aluno', id: a.id, mensalidades: null } : null;
      }),
    }, 'Salvar horários'),
    el('button', { class: 'link', onclick: () => (folha.voltar ? abrirAluno(a) : fecharFolha()) }, folha.voltar ? 'Voltar' : folha.recemCadastrado ? 'Definir depois' : 'Fechar'),
  ];
}

// ---------- Novos ----------

function abaNovos() {
  const novos = dados.alunos.filter((a) => a.status === 'novo');
  const copiarBotao = el('button', {
    class: 'botao lima menor',
    onclick: async () => {
      copiarBotao.textContent = (await copiar(linkConvite())) ? 'Link copiado' : 'Copie o link acima';
    },
  }, 'Copiar link');
  const convite = `Oi! Estou usando o Renova AI para acompanhar a jornada dos meus alunos. Faça seu cadastro em 1 minuto: ${linkConvite()}`;
  const etapa = (n, texto) => el('div', { class: 'linha topo', style: 'gap: 10px' },
    el('span', { class: 'etapa-num', 'aria-hidden': 'true' }, String(n)),
    el('p', { class: 'cresce' }, texto)
  );
  return [
    el('div', { class: 'coluna', style: 'gap: 8px' },
      el('h2', {}, 'Seus alunos se cadastram sozinhos'),
      el('p', { class: 'suave' }, 'Envie o link abaixo. O aluno preenche nome e WhatsApp, sem criar conta nem instalar nada, e o cadastro cai direto aqui, na sua lista.')
    ),
    el('div', { class: 'cartao', style: 'gap: 10px' },
      etapa(1, 'Compartilhe seu link pelo WhatsApp, na bio do Instagram ou onde preferir.'),
      etapa(2, dados.personal.anamneseAtiva
        ? 'O aluno se cadastra pelo celular, sem baixar nada, e responde a ficha de anamnese com poucos toques.'
        : 'O aluno se cadastra pelo celular em menos de 1 minuto, sem baixar nada.'),
      etapa(3, 'O cadastro chega aqui. Você escolhe se é mensalidade ou pacote de aulas e confirma.')
    ),
    el('div', { class: 'cartao escuro' },
      el('p', { class: 'pequeno suave' }, 'Seu link de convite (é o mesmo para todos os alunos)'),
      el('p', { style: "font-family: 'Space Grotesk', sans-serif; font-weight: 700; font-size: 17px; word-break: break-all" }, linkConvite().replace(/^https?:\/\//, '')),
      copiarBotao,
      el('a', { class: 'botao claro menor', href: 'https://wa.me/?text=' + encodeURIComponent(convite), target: '_blank', rel: 'noopener' }, 'Enviar pelo WhatsApp')
    ),
    cartaoPropostas(),
    el('div', { class: 'cartao' },
      el('h3', {}, 'Ficha de anamnese no cadastro'),
      el('p', { class: 'pequeno suave' }, dados.personal.anamneseAtiva
        ? 'Você conhece os objetivos, a rotina, a saúde e o jeito de treinar de cada aluno antes da primeira aula.'
        : 'O aluno preenche só os dados básicos. Ative a anamnese quando quiser.'),
      el('div', { class: 'opcoes' },
        [[true, 'Enviar anamnese'], [false, 'Só dados básicos']].map(([valor, rotulo]) =>
          el('button', {
            class: 'opcao', type: 'button', 'aria-pressed': String(dados.personal.anamneseAtiva === valor),
            onclick: () => dados.personal.anamneseAtiva !== valor && agir(async () => { await api('conta/anamnese', 'PUT', { ativa: valor }); }),
          }, rotulo))
      )
    ),
    cartaoModalidades({ titulo: 'Como você atende', explicar: false }),
    el('h3', {}, novos.length ? `Aguardando sua confirmação (${novos.length})` : 'Aguardando sua confirmação'),
    !novos.length && el('p', { class: 'suave' }, 'Ninguém por enquanto. Quando um aluno se cadastrar pelo link, ele aparece aqui.'),
    novos.map((a) => {
      const detalhes = [
        a.mesInicio ? `Treina desde ${dataBR(a.dataInicio).slice(3)}` : a.jaTreina === false ? null : 'Não informou quando começou',
        a.mesesPausa ? `${meses(a.mesesPausa)} de pausa` : null,
      ].filter(Boolean).join(', com ');
      // O dia de vencimento já vem com o que o aluno escolheu no cadastro, se escolheu.
      // Com proposta aceita, a mensalidade e o dia já vêm do plano em destaque.
      const prop = propostaDoAluno(a);
      const cobranca = camposCobranca('n' + a.id, { diaVenc: a.diaVenc || prop?.dia || null, valor: prop?.plano?.mensal ? prop.plano.valor : null }, { novo: true });
      const faltando = avisoNoFormulario();
      return el('div', { class: 'cartao' },
        el('div', {}, el('h3', {}, a.nome), el('p', { class: 'pequeno suave' }, `Cadastrou-se pelo seu link.${detalhes ? ` ${detalhes}.` : ''}${a.diaVenc ? ` Prefere pagar todo dia ${a.diaVenc}.` : ''} WhatsApp ${whatsLocal(a.whatsapp)}.`)),
        el('div', { class: 'linha', style: 'gap: 6px; flex-wrap: wrap' },
          separarModalidades() && el('span', { class: 'chip neutro' }, ROTULO_MODALIDADE[a.modalidade]),
          a.jaTreina != null && el('span', { class: 'chip ' + (a.jaTreina ? 'neutro' : 'lima') }, a.jaTreina ? 'Já treina com você' : 'Aluno novo'),
          prop && el('button', { class: 'chip lima', style: 'cursor: pointer; font: inherit; font-size: 12px; font-weight: 600', onclick: () => abrirProposta(prop) }, 'Aceitou a proposta')
        ),
        dados.agenda && a.modalidade === 'presencial' && el('div', { class: 'linha entre', style: 'gap: 10px' },
          el('p', { class: 'pequeno linha cresce', style: 'gap: 6px; font-weight: 600' }, icone('relogio', { tamanho: 16 }),
            a.horarios.length
              ? (a.jaTreina ? 'Treina ' : 'Escolheu ') + resumoHorarios(a.horarios)
              : 'Sem horário (agenda estava cheia)'),
          el('button', { class: 'botao claro menor', style: 'width: auto; padding: 0 14px', onclick: () => abrirHorarios(a) }, a.horarios.length ? 'Ajustar' : 'Definir')
        ),
        dados.agenda && a.modalidade === 'presencial' && a.horarios.some((h) => dados.agenda.conflitos.some((c) => c.dia === h.dia && c.hora === h.hora)) &&
          el('p', { class: 'pequeno', style: 'color: var(--coral-texto); font-weight: 600' }, 'Um desses horários já tem outro aluno. Confira antes de confirmar.'),
        a.anamnese && el('div', { class: a.anamnese.alertas.length ? 'cartao alerta-saude' : 'cartao', style: 'padding: 12px; gap: 6px' },
          el('p', { class: 'pequeno', style: 'font-weight: 600' }, a.anamnese.alertas.length ? '⚠ Anamnese com alerta de saúde' : 'Anamnese respondida'),
          a.anamnese.resumo && el('p', { class: 'pequeno' }, a.anamnese.resumo),
          a.anamnese.alertas.map((t) => el('p', { class: 'pequeno' }, '• ' + t)),
          el('p', { class: 'pequeno suave' }, 'Depois de confirmar, todas as respostas ficam na ficha do aluno.')
        ),
        el('form', {
          class: 'coluna',
          onsubmit: (e) => {
            e.preventDefault();
            const c = cobranca.ler();
            if (c.erro) return faltando.mostrar(c.erro);
            agir(() => api('alunos/' + a.id, 'PUT', { ...c, status: 'ativo' }));
          },
        },
          cobranca.nos,
          faltando,
          el('button', { class: 'botao menor', type: 'submit' }, 'Confirmar aluno')
        ),
        el('button', {
          class: 'link pequeno',
          style: 'align-self: flex-start',
          onclick: () => {
            if (confirm(`Recusar o cadastro de ${a.nome}?`)) agir(() => api('alunos/' + a.id, 'DELETE'));
          },
        }, 'Não é meu aluno')
      );
    }),
    el('p', { class: 'pequeno suave' }, 'Prefere cadastrar você mesmo? Use “Novo aluno” na aba Alunos.'),
  ];
}

// ---------- Arte ----------

function reduzirFoto(arquivo) {
  return new Promise((ok, falha) => {
    const img = new Image();
    img.onload = () => {
      const escala = Math.min(1, 900 / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * escala);
      canvas.height = Math.round(img.height * escala);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      ok(canvas.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => falha(new Error('Não consegui abrir essa foto.'));
    img.src = URL.createObjectURL(arquivo);
  });
}

function abaArte() {
  const p = dados.personal;
  const arquivo = el('input', {
    type: 'file', accept: 'image/*', id: 'foto', style: 'display: none',
    onchange: (e) => {
      const escolhido = e.target.files[0];
      if (escolhido) agir(async () => { await api('foto', 'PUT', { foto: await reduzirFoto(escolhido) }); versaoFoto = Date.now(); });
    },
  });
  const tom = el('select', { id: 'tom-ia' },
    el('option', { value: 'zoeiro' }, 'Zoeiro'),
    el('option', { value: 'motivador' }, 'Motivador'),
    el('option', { value: 'carinhoso' }, 'Carinhoso')
  );
  tom.value = p.tom || 'zoeiro';
  const nova = el('input', { id: 'nova', type: 'text', maxlength: '110', placeholder: 'Mais um mês de…' });
  const sugerir = el('button', {
    class: 'botao menor',
    onclick: async () => {
      sugerir.disabled = true;
      sugerir.textContent = 'Criando frases…';
      erro = '';
      try {
        sugestoes = (await api('ia/frases', 'POST', { tom: tom.value })).frases;
      } catch (e) {
        erro = e.message;
      }
      desenhar();
      mostrarErro();
    },
  }, 'Sugerir frases com IA');

  return [
    el('div', { class: 'cartao' },
      el('div', { class: 'linha' },
        p.temFoto
          ? el('img', { src: `/api/foto/${p.slug}?v=${versaoFoto}`, alt: 'Sua foto', style: 'width: 72px; height: 96px; border-radius: 10px; object-fit: cover' })
          : el('div', { class: 'foto vazia', style: 'width: 72px; height: 96px; border-radius: 10px' }, 'Sua foto'),
        el('div', { class: 'coluna cresce', style: 'gap: 8px' },
          el('p', { class: 'pequeno suave' }, 'Esta foto vira o fundo da imagem de conquista que seus alunos compartilham. Fotos em pé funcionam melhor.'),
          arquivo,
          el('label', { class: 'botao claro menor', for: 'foto' }, p.temFoto ? 'Trocar foto' : 'Enviar foto')
        )
      )
    ),
    el('div', {}, el('h2', {}, 'Frases da conquista'), el('p', { class: 'pequeno suave' }, 'O aluno sorteia entre as frases marcadas. Onde aparece {meses}, entra o número de meses de treino dele.')),
    dados.frases.map((f) =>
      el('div', { class: 'cartao', style: 'flex-direction: row; align-items: center; padding: 8px 12px' },
        el('label', { class: 'marca cresce' },
          el('input', { type: 'checkbox', checked: f.ativa, onchange: (e) => agir(() => api('frases/' + f.id, 'PUT', { ativa: e.target.checked })) }),
          el('span', {}, f.texto.replaceAll('{personal}', P()))
        ),
        el('button', { class: 'link pequeno', 'aria-label': 'Apagar frase: ' + f.texto, onclick: () => agir(() => api('frases/' + f.id, 'DELETE')) }, 'Apagar')
      )
    ),
    el('form', {
      class: 'campo',
      onsubmit: (e) => {
        e.preventDefault();
        if (nova.value.trim()) agir(() => api('frases', 'POST', { texto: nova.value }));
      },
    },
      el('label', { for: 'nova' }, 'Adicionar uma frase sua'),
      el('div', { class: 'linha', style: 'gap: 8px' }, nova, el('button', { class: 'botao menor', type: 'submit', style: 'width: auto; min-height: 48px' }, 'Adicionar'))
    ),
    el('div', { class: 'cartao' },
      el('h3', {}, 'Sem ideias? A IA sugere'),
      el('div', { class: 'campo' }, el('label', { for: 'tom-ia' }, 'Tom das frases'), tom),
      sugerir,
      sugestoes.map((s) =>
        el('div', { class: 'linha entre', style: 'padding-top: 10px; border-top: 1px solid #DDE8E5' },
          el('span', { class: 'cresce' }, s),
          el('button', {
            class: 'link pequeno',
            onclick: () => {
              sugestoes = sugestoes.filter((x) => x !== s);
              agir(() => api('frases', 'POST', { texto: s, origem: 'ia' }));
            },
          }, 'Usar')
        )
      ),
      el('p', { class: 'pequeno suave' }, 'Só entram na imagem as frases que você escolher.')
    ),
  ];
}

// ---------- Conta ----------

function abaConta() {
  const p = dados.personal;
  const tipo = el('select', { id: 'pixTipo', name: 'pixTipo' },
    el('option', { value: 'celular' }, 'Celular'),
    el('option', { value: 'cpf_cnpj' }, 'CPF ou CNPJ'),
    el('option', { value: 'email' }, 'E-mail'),
    el('option', { value: 'aleatoria' }, 'Chave aleatória')
  );
  tipo.value = p.pixTipo || 'celular';
  const tom = el('select', { id: 'tom', name: 'tom' },
    el('option', { value: 'zoeiro' }, 'Zoeiro'),
    el('option', { value: 'motivador' }, 'Motivador'),
    el('option', { value: 'carinhoso' }, 'Carinhoso')
  );
  tom.value = p.tom || 'zoeiro';
  let salvo = false;
  const botao = el('button', { class: 'botao', type: 'submit' }, 'Salvar');
  return [
    el('form', {
      class: 'coluna', style: 'gap: 14px',
      onsubmit: async (e) => {
        e.preventDefault();
        const f = e.target;
        erro = '';
        try {
          await api('conta', 'PUT', {
            nome: f.nome.value, pixTipo: tipo.value, pixChave: f.pixChave.value, pixNome: f.pixNome.value, pixCidade: f.pixCidade.value,
            tom: tom.value,
          });
          await api('conta/contato', 'PUT', { celular: f.celular.value, novidades: f.novidades.checked });
          await carregar();
          salvo = true;
        } catch (err) {
          erro = err.message;
        }
        desenhar();
        if (salvo) document.querySelector('#salvo')?.removeAttribute('hidden');
      },
    },
      el('h2', {}, 'Seu Pix'),
      el('p', { class: 'pequeno suave' }, 'O aluno paga direto para você. O app só monta o código copia e cola com o valor.'),
      el('div', { class: 'campo' }, el('label', { for: 'pixTipo' }, 'Tipo de chave'), tipo),
      campo('Chave Pix', { id: 'pixChave', name: 'pixChave', type: 'text', autocapitalize: 'none', value: p.pixChave || '' }),
      campo('Nome de quem recebe (como está no banco)', { id: 'pixNome', name: 'pixNome', type: 'text', maxlength: '60', value: p.pixNome || p.nome }),
      campo('Cidade', { id: 'pixCidade', name: 'pixCidade', type: 'text', maxlength: '40', value: p.pixCidade || '' }, 'input', 'O código Pix exige a cidade de quem recebe.'),
      el('h2', {}, 'Mensagens'),
      el('div', { class: 'campo' }, el('label', { for: 'tom' }, 'Tom das mensagens com IA'), tom, el('p', { class: 'pequeno suave' }, 'Usado quando você pede para a IA reescrever um lembrete ou sugerir frases.')),
      el('h2', {}, 'Você'),
      campo('Seu nome', { id: 'nome', name: 'nome', type: 'text', required: true, value: p.nome }),
      el('p', { class: 'pequeno suave' }, 'E-mail: ' + p.email),
      campoCelular(p.celular),
      marcaNovidades(p.novidades),
      erro && !apagarAberto && el('p', { class: 'erro', role: 'alert' }, erro),
      el('p', { class: 'aviso', id: 'salvo', hidden: true }, 'Dados salvos.'),
      botao
    ),
    el('div', { class: 'cartao' },
      el('h3', {}, 'Modelo da proposta'),
      el('p', { class: 'pequeno suave' }, p.proposta
        ? `CREF ${p.proposta.cref}. Seus valores e condições, usados em todas as propostas.`
        : 'Seus dados profissionais, valores e condições, preenchidos uma vez para enviar propostas aos alunos.'),
      el('button', { class: 'botao claro menor', onclick: () => abrirModeloProposta() }, p.proposta ? 'Editar modelo' : 'Preencher modelo')
    ),
    cartaoAvisos(),
    el('div', { class: 'cartao' },
      el('h3', {}, 'Seu plano'),
      el('p', { class: 'pequeno suave' }, textoSituacao(p.assinatura)),
      p.assinatura.situacao !== 'cortesia' && el('button', { class: 'botao claro menor', onclick: abrirPlanos }, p.assinatura.situacao === 'teste' ? 'Ver planos' : 'Renovar ou trocar de plano')
    ),
    blocoRenovacao(planos, async (msg) => {
      if (msg) {
        msgPagamento = msg;
        await carregarPlanos();
        await carregar();
      }
      desenhar();
    }),
    el('div', { class: 'cartao' },
      el('h3', {}, 'Recuperação de senha'),
      el('p', { class: 'pequeno suave' }, p.temCodigo
        ? 'Você já tem um código de recuperação. Se perdeu, gere outro: o antigo deixa de valer.'
        : 'Você ainda não tem um código de recuperação. Gere um e guarde, para o caso de esquecer a senha.'),
      el('button', {
        class: 'botao claro menor',
        onclick: () => agir(async () => {
          codigoNovo = (await api('conta/recuperacao', 'POST', {})).codigo;
        }),
      }, p.temCodigo ? 'Gerar novo código' : 'Gerar código de recuperação')
    ),
    cartaoExportar(),
    cartaoSuporte({ nome: p.nome, email: p.email }, { motivo: 'tenho uma dúvida' }),
    el('p', { class: 'pequeno suave centro' }, linkTermos('Termos de uso'), ' · ', linkPrivacidade('Privacidade')),
    secaoInstalar(),
    el('button', { class: 'link', onclick: () => agir(async () => { await api('conta/sair', 'POST', {}); dados = null; }) }, 'Sair da conta'),
    cartaoApagarConta(),
  ];
}

// ---------- Montagem ----------

// Ao trocar de aba ou voltar para o app, busca os dados de novo (um aluno pode ter se cadastrado ou pago).
async function trocarAba(id) {
  aba = id;
  erro = '';
  msgPagamento = null;
  msgPush = null;
  desfazer = null;
  desenhar();
  if (id === 'conta') carregarPlanos().then(() => { if (aba === 'conta' && !folha) desenhar(); });
  window.scrollTo(0, 0);
  try {
    await carregar();
    desenhar();
  } catch { /* mantém o que já está na tela */ }
}

document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || (!dados && !travado) || folha || ocupado()) return;
  if (document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
  try {
    await carregar();
    desenhar();
  } catch { /* tenta de novo na próxima vez */ }
});

function desenhar() {
  if (codigoNovo) return montar(telaCodigo());
  if (!dados && travado) return montar(telaTravada());
  if (!dados) return montar(telaConta());
  if (dados.personal.termosPendentes) return montar(telaTermos());
  if (planoPedido && dados.personal.assinatura.situacao !== 'cortesia') return montar(telaPlanoPedido());
  // Primeiro acesso: antes do painel, o personal diz como atende (presencial, online ou os dois)
  // e, se atende presencial, monta a agenda ou escolhe "Não uso agenda". Quem atende só online não precisa de agenda.
  if (dados.personal.usaAgenda == null && !dados.personal.modalidadesDecidida) {
    montar(
      el('header', { class: 'cabeca' },
        el('img', { class: 'cabeca-icone', src: '/icones/icone-192.png', alt: '' }),
        el('div', {}, el('p', { class: 'logo-texto' }, 'Renova', el('span', {}, '.AI')), el('h1', {}, 'Painel de ' + P()))
      ),
      el('div', { class: 'coluna' },
        avisoPagamento(msgPagamento),
        el('p', { class: 'aviso' }, 'Antes de começar, duas perguntas rápidas sobre o seu atendimento.'),
        erro && el('p', { class: 'erro', role: 'alert' }, erro),
        cartaoModalidades()
      )
    );
    return;
  }
  if (dados.personal.usaAgenda == null && dados.personal.modalidades !== 'online') {
    if (folha?.tipo !== 'agenda') folha = { tipo: 'agenda', rascunho: JSON.parse(JSON.stringify(dados.personal.agenda || PADRAO_AGENDA())), nova: true, primeira: true };
    montar(
      el('header', { class: 'cabeca' },
        el('img', { class: 'cabeca-icone', src: '/icones/icone-192.png', alt: '' }),
        el('div', {}, el('p', { class: 'logo-texto' }, 'Renova', el('span', {}, '.AI')), el('h1', {}, 'Painel de ' + P()))
      ),
      avisoPagamento(msgPagamento),
      el('div', { class: 'coluna' }, folhaConfigAgenda())
    );
    return;
  }
  const novos = dados.alunos.filter((a) => a.status === 'novo').length;
  const soOnline = dados.personal.modalidades === 'online';
  if (soOnline && aba === 'agenda') aba = 'inicio';
  const abas = [['inicio', 'Início'], ['alunos', 'Alunos'], ...(soOnline ? [] : [['agenda', 'Agenda']]), ['novos', novos ? `Novos (${novos})` : 'Novos'], ['arte', 'Conquista'], ['conta', 'Conta']];
  contarTela('painel:' + aba);
  const conteudo = { inicio: abaInicio, alunos: abaAlunos, agenda: abaAgenda, novos: abaNovos, arte: abaArte, conta: abaConta }[aba];
  const folhas = { fila: folhaFila, aluno: folhaAluno, pagar: folhaPagar, form: folhaFormulario, pacote: folhaPacote, aula: folhaAula, planos: folhaPlanos, agenda: folhaConfigAgenda, horarios: folhaHorarios, faixas: folhaFaixas,
    modeloProposta: folhaModeloProposta, novaProposta: folhaNovaProposta, proposta: folhaProposta };
  // Mantém a rolagem da janela quando ela é redesenhada com o mesmo conteúdo.
  const rolagem = folha && folha.tipo === tipoAnterior ? document.querySelector('.folha')?.scrollTop || 0 : 0;
  tipoAnterior = folha?.tipo || null;
  montar(
    el('header', { class: 'cabeca' },
      el('img', { class: 'cabeca-icone', src: '/icones/icone-192.png', alt: '' }),
      el('div', { class: 'cresce' }, el('p', { class: 'logo-texto' }, 'Renova', el('span', {}, '.AI')), el('h1', {}, 'Painel de ' + P())),
      botaoOlhinho('topo')
    ),
    el('nav', { class: 'abas', 'aria-label': 'Seções do painel' },
      abas.map(([id, rotulo]) => el('button', { class: 'aba', 'aria-pressed': String(aba === id), onclick: () => trocarAba(id) }, rotulo))
    ),
    avisoPagamento(msgPagamento),
    aba === 'inicio' && cartaoAniversario(), // primeiro da tela, acima de qualquer outro aviso
    aba === 'inicio' && cartaoPassos(),
    aba === 'inicio' && cartaoPedirCelular(),
    aba === 'inicio' && avisoPlano(),
    aba !== 'inicio' && faixaAniversario(),
    aba !== 'conta' && avisoInstalar(),
    erro && !folha && aba !== 'conta' && el('p', { class: 'erro', role: 'alert' }, erro),
    conteudo(),
    folha && janelaDeslizante(folhas[folha.tipo]())
  );
  if (rolagem) document.querySelector('.folha').scrollTop = rolagem;
  sincronizarHistorico();
  avisarErroNovo();
}

iniciarInstalacao(() => {
  if (dados && !codigoNovo && !folha && !planoPedido) desenhar();
});

// Botões da página de vendas: ?criar=1 abre o cadastro e ?plano=anual já deixa o plano escolhido.
{
  const busca = new URLSearchParams(location.search);
  if (busca.has('criar') || busca.has('plano')) {
    if (busca.has('criar')) modoConta = 'criar';
    planoPedido = escolherPlanoInicial(busca.get('plano'));
    history.replaceState(null, '', location.pathname);
  }
}

try {
  const volta = voltaDoCheckout(async (r) => {
    // O Pix confirmou enquanto a tela estava aberta.
    if (r.status === 'aprovado') registrarConversao('assinatura');
    msgPagamento = r;
    await carregar();
    desenhar();
  });
  await carregar();
  // Aberto pela notificação de aniversário: o cartão do Início aparece inteiro.
  if (new URLSearchParams(location.search).has('aniversario')) {
    aniversarioAberto = true;
    history.replaceState(null, '', location.pathname);
  }
  estadoPush = await estadoDoPush();
  if (estadoPush === 'ativo') confirmarInscricao();
  msgPagamento = await volta;
  if (msgPagamento?.status === 'aprovado') {
    registrarConversao('assinatura');
    await carregar();
  }
  desenhar();
  // Aberto pelo compartilhamento do WhatsApp (Android): o leitor já abre com o comprovante.
  if (dados && new URLSearchParams(location.search).has('comprovante')) abrirSeCompartilhado(await opcoesDoLeitor());
  const a = dados?.personal.assinatura;
  if (a && (a.situacao === 'teste' || (a.situacao === 'ativa' && a.diasRestantes <= 5))) {
    await carregarPlanos();
    if (!folha) desenhar();
  }
} catch (e) {
  montar(el('h1', {}, 'Não foi possível abrir o painel'), el('p', { class: 'suave' }, e.message));
}
