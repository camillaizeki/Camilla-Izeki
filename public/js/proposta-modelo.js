// Proposta para alunos: regras usadas no painel, na página da proposta e no servidor (o servidor importa este arquivo).
// O personal preenche o modelo uma vez (dados profissionais, valores e condições). Cada proposta enviada guarda
// uma cópia do que foi mostrado ao aluno, para o aceite valer sobre o texto exato daquele dia.

export const TITULO_PROFISSIONAL = 'Profissional de Educação Física';

export const GRUPOS = {
  mensal: { rotulo: 'Planos mensais', unidade: '/mês', exemplo: 'Ex.: 3x por semana' },
  aula: { rotulo: 'Por aula', unidade: '/aula', exemplo: 'Ex.: Aula avulsa' },
  grupo: { rotulo: 'Aulas em grupo', unidade: '/aula', exemplo: 'Ex.: 2 pessoas' },
};
// Quais tabelas de valores cada modalidade usa.
export const GRUPOS_DA_MODALIDADE = { presencial: ['mensal', 'aula', 'grupo'], online: ['mensal'] };

export const FORMAS = { pix: 'Pix', cartao: 'Cartão', dinheiro: 'Dinheiro', transferencia: 'Transferência' };

// Números das condições: mínimo, máximo e padrão.
export const LIMITES = {
  antecedencia: [1, 72, 24], // horas de aviso para remarcar (presencial)
  reposicoes: [0, 8, 2], // reposições por mês (presencial)
  atraso: [1, 60, 15], // dias de atraso até suspender
  pausa: [0, 90, 30], // dias de pausa por ano (0 = não menciona)
  avisoPrevio: [0, 60, 30], // dias de aviso para encerrar
  validade: [1, 30, 7], // dias para aceitar a proposta
};

export const ROTULO_MODALIDADE = { presencial: 'Personal Trainer', online: 'Consultoria Online' };

// Modelo inicial: o personal só completa. Os valores começam em branco (nunca sugerimos preço).
export function modeloPadrao(p = {}) {
  return {
    cref: '',
    whatsapp: '',
    email: p.email || '',
    documento: p.pixTipo === 'cpf_cnpj' ? p.pixChave || '' : '',
    desde: null,
    formacao: [],
    presencial: {
      locais: '',
      incluso: ['Avaliação física inicial', 'Treino individualizado para o seu objetivo', 'Acompanhamento em todas as aulas', 'Reavaliações periódicas'],
      precos: [
        { grupo: 'mensal', descricao: '2x por semana', valor: null },
        { grupo: 'mensal', descricao: '3x por semana', valor: null },
        { grupo: 'mensal', descricao: '5x por semana', valor: null },
        { grupo: 'aula', descricao: 'Aula avulsa', valor: null },
      ],
    },
    online: {
      incluso: ['Treino personalizado para o seu objetivo', 'Acesso ao aplicativo com vídeos dos exercícios', 'Ajustes no treino conforme a sua evolução', 'Suporte pelo WhatsApp'],
      precos: [
        { grupo: 'mensal', descricao: '2 a 3 treinos distintos', valor: null },
        { grupo: 'mensal', descricao: '4 a 5 treinos distintos', valor: null },
      ],
    },
    condicoes: { ...Object.fromEntries(Object.entries(LIMITES).map(([k, v]) => [k, v[2]])), formas: ['pix'] },
  };
}

const limpo = (t, max) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const lista = (v, maxItens, maxTexto) =>
  (Array.isArray(v) ? v : String(v || '').split('\n')).map((x) => limpo(x, maxTexto)).filter(Boolean).slice(0, maxItens);

// Confere o modelo enviado pelo painel. "normalizarWhats" vem do servidor (mesma regra do cadastro de alunos).
export function validarModelo(d, { normalizarWhats = (w) => String(w || '').replace(/\D/g, ''), ano = new Date().getFullYear() } = {}) {
  if (!d || typeof d !== 'object') throw new Error('Não entendi o modelo da proposta.');
  const cref = limpo(d.cref, 30);
  if (cref.length < 3) throw new Error('Informe o seu CREF.');
  if (!String(d.whatsapp || '').trim()) throw new Error('Informe o WhatsApp para contato.');
  const whatsapp = normalizarWhats(d.whatsapp);
  const email = limpo(d.email, 120).toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Confira o e-mail para contato.');
  const digitos = String(d.documento || '').replace(/\D/g, '');
  if (digitos && digitos.length !== 11 && digitos.length !== 14) throw new Error('Confira o CPF ou CNPJ (ou deixe em branco).');
  let desde = null;
  if (d.desde != null && d.desde !== '') {
    desde = Number(d.desde);
    if (!Number.isInteger(desde) || desde < 1960 || desde > ano) throw new Error('Confira o ano em que começou a atuar.');
  }
  const precos = (secao, modalidade) => {
    const itens = Array.isArray(secao?.precos) ? secao.precos : [];
    if (itens.length > 20) throw new Error('São no máximo 20 valores por modalidade.');
    return itens.map((x) => {
      const grupo = GRUPOS_DA_MODALIDADE[modalidade].includes(x?.grupo) ? x.grupo : null;
      const descricao = limpo(x?.descricao, 60);
      const valor = Number(x?.valor);
      if (!grupo) throw new Error('Valor com tipo desconhecido.');
      if (!descricao) throw new Error('Toda linha de valor precisa de uma descrição.');
      if (!Number.isInteger(valor) || valor < 100 || valor > 10000000) throw new Error(`Confira o valor de "${descricao}".`);
      return { grupo, descricao, valor };
    });
  };
  const c = d.condicoes || {};
  const condicoes = {};
  for (const [k, [min, max, padrao]] of Object.entries(LIMITES)) {
    const n = c[k] == null || c[k] === '' ? padrao : Number(c[k]);
    if (!Number.isInteger(n) || n < min || n > max) throw new Error('Confira os números das condições.');
    condicoes[k] = n;
  }
  // Texto das condições escrito pelo personal (null = texto padrão). A desistência legal não entra aqui.
  const textos = {};
  for (const m of ['presencial', 'online']) {
    const v = d.textos?.[m];
    if (v == null) { textos[m] = null; continue; }
    if (!Array.isArray(v) || v.length > 12) throw new Error('São no máximo 12 condições.');
    const itens = v
      .map((x) => ({ titulo: limpo(x?.titulo, 40), texto: String(x?.texto ?? '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, 600) }))
      .filter((x) => x.titulo || x.texto)
      .filter((x) => x.titulo.toLowerCase() !== DESISTENCIA.titulo.toLowerCase());
    const incompleta = itens.find((x) => !x.titulo || !x.texto);
    if (incompleta) throw new Error(incompleta.titulo ? `Escreva o texto da condição "${incompleta.titulo}".` : 'Toda condição precisa de um título.');
    textos[m] = itens.length ? itens : null;
  }
  condicoes.formas = (Array.isArray(c.formas) ? c.formas : []).filter((f, i, todas) => FORMAS[f] && todas.indexOf(f) === i);
  if (!condicoes.formas.length) throw new Error('Escolha ao menos uma forma de pagamento.');
  return {
    cref,
    whatsapp,
    email,
    documento: digitos ? String(d.documento).trim().slice(0, 20) : '',
    desde,
    formacao: lista(d.formacao, 15, 160),
    presencial: { locais: limpo(d.presencial?.locais, 160), incluso: lista(d.presencial?.incluso, 12, 120), precos: precos(d.presencial, 'presencial') },
    online: { incluso: lista(d.online?.incluso, 12, 120), precos: precos(d.online, 'online') },
    condicoes,
    textos,
  };
}

export function lerModelo(texto) {
  if (!texto) return null;
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
}

// O modelo está pronto para enviar uma proposta desta modalidade?
export function faltaNoModelo(modelo, modalidade) {
  if (!modelo?.cref || !modelo?.whatsapp) return 'dados';
  if (!modelo[modalidade]?.precos?.length) return 'valores';
  return null;
}

// Prazo legal do online: sempre entra na proposta e não é editável.
export const DESISTENCIA = {
  titulo: 'Desistência',
  texto: 'Como a contratação é feita a distância, você pode desistir em até 7 dias após o aceite, com devolução integral do que pagou (art. 49 do Código de Defesa do Consumidor).',
};

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const juntar = (itens) => (itens.length <= 1 ? itens.join('') : itens.slice(0, -1).join(', ') + ' ou ' + itens[itens.length - 1]);

// Condições em texto simples, na voz do personal. Ficam gravadas na proposta enviada.
export function textosCondicoes(modalidade, c, dia) {
  const online = modalidade === 'online';
  const formas = juntar(c.formas.map((f) => FORMAS[f]));
  const saida = [];
  if (!online) {
    saida.push({
      titulo: 'Remarcação',
      texto: c.reposicoes > 0
        ? `Para remarcar, avise com pelo menos ${plural(c.antecedencia, 'hora', 'horas')} de antecedência: a aula é reposta em outro horário, até ${plural(c.reposicoes, 'reposição', 'reposições')} por mês. Falta sem aviso conta como aula dada. Aula que eu precisar cancelar é reposta ou descontada.`
        : `Se não puder vir, avise com pelo menos ${plural(c.antecedencia, 'hora', 'horas')} de antecedência. Aulas desmarcadas e faltas não têm reposição. Aula que eu precisar cancelar é reposta ou descontada.`,
    });
  }
  const vence = dia
    ? `O pagamento vence todo dia ${dia}${dia >= 29 ? ' (nos meses mais curtos, no último dia)' : ''}`
    : 'O pagamento vence no dia combinado';
  saida.push({
    titulo: 'Pagamento',
    texto: `${vence}, por ${formas}. Com mais de ${plural(c.atraso, 'dia', 'dias')} de atraso, ${online ? 'o acompanhamento fica suspenso' : 'as aulas ficam suspensas'} até o pagamento.`,
  });
  if (c.pausa > 0) {
    saida.push({ titulo: 'Pausas', texto: `Pausas como férias ou viagem, de até ${plural(c.pausa, 'dia', 'dias')} por ano, são combinadas com antecedência.` });
  }
  saida.push({
    titulo: 'Saúde',
    texto: 'Você declara estar apto(a) para a atividade física e se compromete a me avisar de qualquer mudança na sua saúde. Em caso de restrição, posso pedir um atestado médico.',
  });
  saida.push({
    titulo: 'Encerramento',
    texto: c.avisoPrevio > 0
      ? `O acompanhamento não tem prazo para acabar. Qualquer um de nós pode encerrar avisando com ${plural(c.avisoPrevio, 'dia', 'dias')} de antecedência, sem multa. O período já utilizado continua devido.`
      : 'O acompanhamento não tem prazo para acabar. Qualquer um de nós pode encerrar a qualquer momento, sem multa. O período já utilizado continua devido.',
  });
  if (online) saida.push({ ...DESISTENCIA });
  saida.push({ titulo: 'Seus dados', texto: 'Seus dados e informações de saúde são usados só para o seu acompanhamento e não são repassados a ninguém.' });
  return saida;
}

// Condições de uma modalidade: o texto que o personal escreveu (se personalizou) ou o padrão gerado dos números.
// No online, a desistência legal entra sempre, no fim.
export function condicoesDoModelo(modalidade, modelo, dia) {
  const proprio = modelo.textos?.[modalidade];
  if (!proprio?.length) return textosCondicoes(modalidade, modelo.condicoes, dia);
  return [...proprio.map((x) => ({ titulo: x.titulo, texto: x.texto })), ...(modalidade === 'online' ? [{ ...DESISTENCIA }] : [])];
}

// Monta o conteúdo da proposta enviada (a cópia que o aluno vê e aceita).
// "destaque" é a posição, na lista de valores da modalidade, do plano sugerido (ou null).
export function montarProposta({ personal, modelo, modalidade, para, destaque = null, dia = null, observacao = '', hoje, validaAte }) {
  const secao = modelo[modalidade];
  const precos = secao.precos.map((x, i) => ({ ...x, destaque: i === destaque }));
  const anoHoje = Number(hoje.slice(0, 4));
  return {
    versao: 1,
    modalidade,
    titulo: ROTULO_MODALIDADE[modalidade],
    para,
    emitidaEm: hoje,
    validaAte,
    personal: {
      nome: personal.nome.trim(),
      titulo: TITULO_PROFISSIONAL,
      cref: modelo.cref,
      whatsapp: modelo.whatsapp,
      email: modelo.email || '',
      documento: modelo.documento || '',
      anos: modelo.desde ? Math.max(0, anoHoje - modelo.desde) : null,
      formacao: modelo.formacao || [],
      locais: modalidade === 'presencial' ? secao.locais || '' : '',
      slug: personal.slug,
      temFoto: !!personal.foto,
    },
    incluso: secao.incluso || [],
    grupos: GRUPOS_DA_MODALIDADE[modalidade]
      .map((g) => ({ grupo: g, rotulo: GRUPOS[g].rotulo, unidade: GRUPOS[g].unidade, itens: precos.filter((x) => x.grupo === g).map(({ descricao, valor, destaque: d }) => ({ descricao, valor, destaque: d })) }))
      .filter((g) => g.itens.length),
    // Com texto próprio, o dia do vencimento escolhido na proposta aparece junto dos valores.
    pagamento: { dia: dia || null, formas: modelo.condicoes.formas.map((f) => FORMAS[f]), textoProprio: !!modelo.textos?.[modalidade]?.length },
    observacao: observacao || '',
    condicoes: condicoesDoModelo(modalidade, modelo, dia),
  };
}

// Plano sugerido de uma proposta enviada: { descricao, valor, mensal }.
export function planoDestacado(conteudo) {
  for (const g of conteudo?.grupos || []) {
    const item = g.itens.find((x) => x.destaque);
    if (item) return { descricao: item.descricao, valor: item.valor, mensal: g.grupo === 'mensal' };
  }
  return null;
}

// CPF com dígitos verificadores corretos.
export function cpfValido(cpf) {
  const d = String(cpf || '').replace(/\D/g, '');
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const digito = (n) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(d[i]) * (n + 1 - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return digito(9) === Number(d[9]) && digito(10) === Number(d[10]);
}

export const formatarCpf = (valor) => {
  const d = String(valor || '').replace(/\D/g, '').slice(0, 11);
  return d.replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d{1,2})$/, '.$1-$2');
};

// Só o meio do CPF aparece na página pública: ***.456.789-**
export const cpfMascarado = (cpf) => {
  const d = String(cpf || '').replace(/\D/g, '');
  return d.length === 11 ? `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**` : '';
};
