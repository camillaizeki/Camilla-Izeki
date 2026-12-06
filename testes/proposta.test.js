// Proposta para alunos: modelo preenchido uma vez, envio, página pública, aceite com CPF e vínculo com o cadastro.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bancoFalso } from './banco-falso.js';
import { atenderApi } from '../src/api.js';
import { esquecerBanco } from '../lib/banco.js';
import { cpfValido, formatarCpf, cpfMascarado, textosCondicoes, validarModelo, modeloPadrao, condicoesDoModelo, LIMITES } from '../public/js/proposta-modelo.js';

function cliente(env) {
  let cookie = '';
  const chamar = async (caminho, metodo = 'GET', dados, cabecalhos = {}) => {
    const url = 'https://renova.exemplo/api/' + caminho;
    const r = await atenderApi(
      new Request(url, { method: metodo, headers: { 'content-type': 'application/json', cookie, ...cabecalhos }, body: dados ? JSON.stringify(dados) : undefined }),
      env,
      caminho.split('/')
    );
    const c = r.headers.get('set-cookie');
    if (c) cookie = c.split(';')[0];
    return { status: r.status, corpo: await r.json() };
  };
  return { chamar, sair: () => { const c = cookie; cookie = ''; return c; }, entrar: (c) => { cookie = c; } };
}

const MODELO = {
  cref: '005610-G/GO',
  whatsapp: '(62) 982225350',
  email: 'laisse@exemplo.com',
  desde: 2011,
  formacao: 'Graduação em Educação Física\nPós-graduação em Fisiologia do Exercício\n\n',
  presencial: {
    locais: 'Academias e condomínios',
    incluso: ['Avaliação física inicial'],
    precos: [
      { grupo: 'mensal', descricao: '2x por semana', valor: 120000 },
      { grupo: 'mensal', descricao: '3x por semana', valor: 180000 },
      { grupo: 'aula', descricao: 'Aula avulsa', valor: 20000 },
      { grupo: 'grupo', descricao: '2 pessoas', valor: 20000 },
    ],
  },
  online: { incluso: ['Acesso ao aplicativo'], precos: [{ grupo: 'mensal', descricao: '2 a 3 treinos distintos', valor: 35000 }] },
  condicoes: { antecedencia: 24, reposicoes: 2, atraso: 15, pausa: 30, avisoPrevio: 30, validade: 7, formas: ['pix', 'cartao'] },
};

test('CPF: dígitos verificadores, máscara e versão escondida', () => {
  assert.equal(cpfValido('529.982.247-25'), true);
  assert.equal(cpfValido('52998224724'), false);
  assert.equal(cpfValido('111.111.111-11'), false);
  assert.equal(cpfValido('123'), false);
  assert.equal(formatarCpf('52998224725'), '529.982.247-25');
  assert.equal(formatarCpf('5299822'), '529.982.2');
  assert.equal(cpfMascarado('52998224725'), '***.982.247-**');
});

test('condições: seis itens curtos, desistência só no online', () => {
  const c = { ...modeloPadrao().condicoes, formas: ['pix', 'cartao'] };
  const presencial = textosCondicoes('presencial', c, 31);
  const online = textosCondicoes('online', c, null);
  assert.equal(presencial.length, 6);
  assert.equal(online.length, 6);
  assert.deepEqual(presencial.map((x) => x.titulo), ['Remarcação', 'Pagamento', 'Pausas', 'Saúde', 'Encerramento', 'Seus dados']);
  assert.ok(online.some((x) => x.titulo === 'Desistência' && /7 dias/.test(x.texto)));
  assert.ok(!presencial.some((x) => x.titulo === 'Desistência'));
  assert.match(presencial[1].texto, /todo dia 31 \(nos meses mais curtos, no último dia\), por Pix ou Cartão/);
  assert.match(online[0].texto, /no dia combinado/);
  assert.match(online[0].texto, /o acompanhamento fica suspenso/);
  // Sem reposição e sem pausa
  const sem = textosCondicoes('presencial', { ...c, reposicoes: 0, pausa: 0, avisoPrevio: 0 }, 5);
  assert.match(sem[0].texto, /não têm reposição/);
  assert.ok(!sem.some((x) => x.titulo === 'Pausas'));
  assert.match(sem.find((x) => x.titulo === 'Encerramento').texto, /a qualquer momento/);
});

test('modelo: confere CREF, WhatsApp, valores e números das condições', () => {
  const ok = validarModelo(MODELO, { normalizarWhats: (w) => '55' + w.replace(/\D/g, '') });
  assert.deepEqual(ok.formacao, ['Graduação em Educação Física', 'Pós-graduação em Fisiologia do Exercício']);
  assert.equal(ok.whatsapp, '5562982225350');
  assert.throws(() => validarModelo({ ...MODELO, cref: '' }), /CREF/);
  assert.throws(() => validarModelo({ ...MODELO, whatsapp: '' }), /WhatsApp/);
  assert.throws(() => validarModelo({ ...MODELO, online: { precos: [{ grupo: 'grupo', descricao: 'x', valor: 100 }] } }), /tipo/);
  assert.throws(() => validarModelo({ ...MODELO, online: { precos: [{ grupo: 'mensal', descricao: 'Plano', valor: 0 }] } }), /valor de "Plano"/);
  assert.throws(() => validarModelo({ ...MODELO, condicoes: { ...MODELO.condicoes, validade: 90 } }), /condições/);
  assert.throws(() => validarModelo({ ...MODELO, condicoes: { ...MODELO.condicoes, formas: [] } }), /forma de pagamento/);
  // Números vazios ficam com o padrão
  const padrao = validarModelo({ ...MODELO, condicoes: { formas: ['pix'] } });
  assert.equal(padrao.condicoes.validade, LIMITES.validade[2]);
});

test('proposta: modelo, envio, página pública, aceite e cadastro pelo convite', async () => {
  esquecerBanco();
  const env = { DB: bancoFalso() };
  const { chamar, sair, entrar } = cliente(env);
  await chamar('conta/criar', 'POST', { nome: 'Laisse Queiroz', email: 'laisse@exemplo.com', senha: 'senha-forte-1', slug: 'laisse', aceiteTermos: true });
  await chamar('conta/modalidades', 'PUT', { modalidades: 'ambos' });
  await chamar('conta/agenda/uso', 'PUT', { usa: false });

  // Sem modelo, não envia
  let r = await chamar('propostas', 'POST', { nome: 'Ana Souza', modalidade: 'presencial' });
  assert.equal(r.status, 409);
  assert.equal(r.corpo.codigo, 'modelo_incompleto');

  assert.equal((await chamar('conta/proposta', 'PUT', { ...MODELO, cref: '' })).status, 400);
  r = await chamar('conta/proposta', 'PUT', MODELO);
  assert.equal(r.status, 200);
  r = await chamar('painel');
  assert.equal(r.corpo.personal.proposta.cref, '005610-G/GO');
  assert.equal(r.corpo.personal.proposta.whatsapp, '5562982225350');
  assert.deepEqual(r.corpo.propostas, []);

  // Proposta para quem ainda não é aluno, com o plano de 3x em destaque
  r = await chamar('propostas', 'POST', { nome: 'Ana Souza', whatsapp: '(62) 911112222', modalidade: 'presencial', destaque: 1, diaVenc: 10, observacao: 'Primeira avaliação por minha conta.' });
  assert.equal(r.status, 200);
  const { token, id } = r.corpo;
  assert.match(token, /^[0-9a-f]{24}$/);
  // Destaque fora da lista é recusado
  assert.equal((await chamar('propostas', 'POST', { nome: 'Bia', modalidade: 'online', destaque: 3 })).status, 400);

  // O personal conferindo a própria proposta não marca como vista
  r = await chamar('proposta/' + token);
  assert.equal(r.corpo.dono, true);
  assert.equal(r.corpo.situacao, 'enviada');
  const pc = r.corpo.proposta;
  assert.equal(pc.titulo, 'Personal Trainer');
  assert.equal(pc.para, 'Ana Souza');
  assert.equal(pc.personal.cref, '005610-G/GO');
  assert.equal(pc.personal.anos, Number(pc.emitidaEm.slice(0, 4)) - 2011);
  assert.deepEqual(pc.grupos.map((g) => g.grupo), ['mensal', 'aula', 'grupo']);
  assert.equal(pc.grupos[0].itens[1].destaque, true);
  assert.equal(pc.grupos[0].itens[0].destaque, false);
  assert.deepEqual(pc.pagamento, { dia: 10, formas: ['Pix', 'Cartão'], textoProprio: false });
  assert.equal(pc.condicoes.length, 6);
  assert.equal(pc.observacao, 'Primeira avaliação por minha conta.');

  // Mudar o modelo depois não muda a proposta já enviada
  await chamar('conta/proposta', 'PUT', { ...MODELO, presencial: { ...MODELO.presencial, precos: [{ grupo: 'mensal', descricao: '2x por semana', valor: 150000 }] } });
  const pessoal = sair();
  r = await chamar('proposta/' + token);
  assert.equal(r.corpo.dono, false);
  assert.equal(r.corpo.proposta.grupos[0].itens[0].valor, 120000);
  assert.equal(r.corpo.cadastro.slug, 'laisse');
  assert.equal(r.corpo.aceite, null);

  // Aceite: nome completo, CPF válido e a marcação obrigatória
  assert.match((await chamar(`proposta/${token}/aceite`, 'POST', { nome: 'Ana', cpf: '529.982.247-25', aceite: true })).corpo.erro, /nome completo/);
  assert.match((await chamar(`proposta/${token}/aceite`, 'POST', { nome: 'Ana Souza', cpf: '529.982.247-24', aceite: true })).corpo.erro, /CPF/);
  assert.match((await chamar(`proposta/${token}/aceite`, 'POST', { nome: 'Ana Souza', cpf: '529.982.247-25' })).corpo.erro, /aceita/);
  r = await chamar(`proposta/${token}/aceite`, 'POST', { nome: '  Ana   Souza Lima ', cpf: '529.982.247-25', aceite: true, imagem: true }, { 'cf-connecting-ip': '200.1.2.3', 'user-agent': 'Teste' });
  assert.equal(r.status, 200);
  assert.equal((await chamar(`proposta/${token}/aceite`, 'POST', { nome: 'Ana Souza', cpf: '529.982.247-25', aceite: true })).status, 409);
  r = await chamar('proposta/' + token);
  assert.equal(r.corpo.situacao, 'aceita');
  assert.equal(r.corpo.aceite.nome, 'Ana Souza Lima');
  assert.equal(r.corpo.aceite.cpf, '***.982.247-**', 'a página pública não mostra o CPF inteiro');
  assert.deepEqual(r.corpo.cadastro, { slug: 'laisse', nome: 'Ana Souza Lima', whatsapp: '5562911112222', modalidade: 'presencial', dia: 10 });
  const linha = env.DB.sqlite.prepare('SELECT aceite_ip, aceite_agente, aceite_imagem, vista_em FROM propostas WHERE id = ?').get(id);
  assert.equal(linha.aceite_ip, '200.1.2.3');
  assert.equal(linha.aceite_agente, 'Teste');
  assert.equal(linha.aceite_imagem, 1);
  assert.ok(linha.vista_em);

  // Cadastro pelo convite vindo da proposta: a proposta passa a ser do aluno
  r = await chamar('convite/laisse', 'POST', { nome: 'Ana Souza Lima', whatsapp: '62911112222', aceite: true, tipo: 'novo', modalidade: 'presencial', horarios: [], proposta: token });
  assert.equal(r.status, 200);
  assert.equal((await chamar('proposta/' + token)).corpo.cadastro, null, 'já é aluno: não oferece cadastro de novo');

  entrar(pessoal);
  r = await chamar('painel');
  const ana = r.corpo.alunos.find((a) => a.nome === 'Ana Souza Lima');
  const prop = r.corpo.propostas.find((x) => x.id === id);
  assert.equal(prop.alunoId, ana.id);
  assert.equal(prop.situacao, 'aceita');
  assert.deepEqual(prop.plano, { descricao: '3x por semana', valor: 180000, mensal: true });
  assert.equal(prop.dia, 10);
  assert.equal(prop.aceite.cpf, '52998224725', 'o personal vê o CPF inteiro');
  assert.equal(prop.aceite.imagem, true);

  // Proposta para aluno já cadastrado (online) e vencida não aceita mais
  r = await chamar('propostas', 'POST', { alunoId: ana.id, modalidade: 'online' });
  const t2 = r.corpo.token;
  env.DB.sqlite.prepare("UPDATE propostas SET valida_ate = '2020-01-01' WHERE token = ?").run(t2);
  sair();
  r = await chamar('proposta/' + t2);
  assert.equal(r.corpo.situacao, 'vencida');
  assert.equal(r.corpo.proposta.titulo, 'Consultoria Online');
  assert.ok(r.corpo.proposta.condicoes.some((x) => x.titulo === 'Desistência'));
  assert.equal((await chamar(`proposta/${t2}/aceite`, 'POST', { nome: 'Ana Souza', cpf: '529.982.247-25', aceite: true })).status, 410);
  assert.equal((await chamar('proposta/naoexiste')).status, 404);

  // Excluir o aluno mantém a proposta na lista, sem vínculo; apagar a proposta tira da lista
  entrar(pessoal);
  await chamar('alunos/' + ana.id, 'DELETE');
  r = await chamar('painel');
  assert.equal(r.corpo.propostas.length, 2);
  assert.ok(r.corpo.propostas.every((x) => x.alunoId === null));
  await chamar('propostas/' + id, 'DELETE');
  assert.equal((await chamar('painel')).corpo.propostas.length, 1);

  // Cadastro manual a partir de uma proposta aceita
  r = await chamar('propostas', 'POST', { nome: 'Caio Reis', modalidade: 'presencial' });
  const t3 = r.corpo;
  sair();
  await chamar(`proposta/${t3.token}/aceite`, 'POST', { nome: 'Caio Reis', cpf: '529.982.247-25', aceite: true });
  entrar(pessoal);
  r = await chamar('alunos', 'POST', { nome: 'Caio Reis', whatsapp: '62933334444', modo: 'mensal', valor: 120000, diaVenc: 5, modalidade: 'presencial', propostaId: t3.id });
  assert.equal((await chamar('painel')).corpo.propostas.find((x) => x.id === t3.id).alunoId, r.corpo.id);
});

test('texto das condições: o personal pode escrever o seu, e a desistência do online continua', async () => {
  const proprio = [{ titulo: 'Remarcação', texto: 'Avise com 12 horas.\nSem reposição em feriados.' }, { titulo: 'Pagamento', texto: 'Pix até o dia 5.' }];
  const m = validarModelo({ ...MODELO, textos: { presencial: proprio, online: [...proprio, { titulo: 'desistência', texto: 'sem prazo' }] } });
  assert.deepEqual(m.textos.presencial, proprio);
  assert.equal(m.textos.online.length, 2, 'a desistência legal não é editável');
  assert.deepEqual(condicoesDoModelo('presencial', m, 10), proprio);
  const online = condicoesDoModelo('online', m, null);
  assert.equal(online.length, 3);
  assert.equal(online[2].titulo, 'Desistência');
  assert.match(online[2].texto, /7 dias/);
  // Sem texto próprio: padrão gerado dos números
  assert.equal(validarModelo(MODELO).textos.presencial, null);
  assert.equal(condicoesDoModelo('presencial', validarModelo(MODELO), 10).length, 6);
  // Linhas vazias somem; título sem texto é recusado
  assert.equal(validarModelo({ ...MODELO, textos: { presencial: [{ titulo: '', texto: '' }] } }).textos.presencial, null);
  assert.throws(() => validarModelo({ ...MODELO, textos: { presencial: [{ titulo: 'Saúde', texto: '' }] } }), /texto da condição "Saúde"/);
  assert.throws(() => validarModelo({ ...MODELO, textos: { presencial: [{ titulo: '', texto: 'algo' }] } }), /título/);

  // Pela API: a proposta enviada leva o texto próprio e marca o dia junto dos valores
  esquecerBanco();
  const env = { DB: bancoFalso() };
  const { chamar } = cliente(env);
  await chamar('conta/criar', 'POST', { nome: 'Laisse Queiroz', email: 'l2@exemplo.com', senha: 'senha-forte-1', slug: 'laisse2', aceiteTermos: true });
  await chamar('conta/proposta', 'PUT', { ...MODELO, textos: { presencial: proprio, online: null } });
  const { token } = (await chamar('propostas', 'POST', { nome: 'Ana Souza', modalidade: 'presencial', diaVenc: 10 })).corpo;
  const pr = (await chamar('proposta/' + token)).corpo.proposta;
  assert.deepEqual(pr.condicoes, proprio);
  assert.deepEqual(pr.pagamento, { dia: 10, formas: ['Pix', 'Cartão'], textoProprio: true });
  const { token: t2 } = (await chamar('propostas', 'POST', { nome: 'Bia Lima', modalidade: 'online' })).corpo;
  const pr2 = (await chamar('proposta/' + t2)).corpo.proposta;
  assert.equal(pr2.pagamento.textoProprio, false);
  assert.equal(pr2.condicoes.length, 6);
});
