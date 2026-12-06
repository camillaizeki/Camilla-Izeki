// Termos de uso, autorizações do aluno (saúde e imagem) e exportação dos dados do personal.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bancoFalso } from './banco-falso.js';
import { atenderApi, VERSAO_TERMOS } from '../src/api.js';
import { esquecerBanco } from '../lib/banco.js';
import { montarCSV } from '../lib/exportar.js';

const anamnese = () => ({
  respostas: {
    objetivos: ['Emagrecer', 'Melhorar o condicionamento'],
    meta: 'Perder peso',
    experiencia: 'Parado há mais de 1 ano',
    atividades: ['Crossfit', 'Outra'],
    frequencia: '3',
    trabalho: 'Sentado quase o dia todo',
    sono: '6 a 7 h',
    descanso: 'Às vezes',
    estresse: 'Alto',
    lesao: 'Sim',
    condicoes: ['Pressão alta', 'Outra'],
    sinais: 'Não',
    remedio: 'Sim',
    liberacao: 'Meu médico pediu cautela',
    personalidade: 'Mais reservado',
    conversa: 'Foco total, pouca conversa',
    motivacao: ['Ver números evoluindo (carga, medidas)', 'Ser desafiado'],
    aperta: 'Incentive com calma',
    previsivel: 'Gosto de saber antes',
    faltas: ['Cansaço'],
    importante: ['Acompanhar minha evolução'],
    jaTreina: 'Sim',
    melhorar: ['Mais variedade'],
  },
  detalhes: { meta: '8', atividades: 'Beach tennis', lesao: 'Joelho direito, cirurgia de menisco em 2024, faço fisioterapia', condicoes: 'Hipotireoidismo', remedio: 'Losartana', melhorar: 'Treinos de fim de semana' },
  consentimentoSaude: true,
});

function cliente(env) {
  let cookie = '';
  const chamar = async (caminho, metodo = 'GET', dados) => {
    const r = await atenderApi(
      new Request('https://renova.exemplo/api/' + caminho, {
        method: metodo,
        headers: { 'content-type': 'application/json', cookie },
        body: dados ? JSON.stringify(dados) : undefined,
      }),
      env,
      caminho.split('?')[0].split('/')
    );
    const c = r.headers.get('set-cookie');
    if (c) cookie = c.split(';')[0];
    const tipo = r.headers.get('content-type') || '';
    return {
      status: r.status,
      tipo,
      anexo: r.headers.get('content-disposition'),
      // ignoreBOM: mantém o BOM das planilhas, que o Excel usa para reconhecer os acentos
      corpo: tipo.startsWith('application/json') && !r.headers.get('content-disposition')
        ? await r.json()
        : new TextDecoder('utf-8', { ignoreBOM: true }).decode(await r.arrayBuffer()),
    };
  };
  return { chamar, guardar: () => cookie, usar: (c) => { cookie = c; } };
}

test('termos: aceite obrigatório ao criar a conta e reaceite de quem tinha conta antes', async () => {
  esquecerBanco();
  const env = { DB: bancoFalso() };
  const { chamar } = cliente(env);
  const dados = { nome: 'Rafa Lima', email: 'rafa@exemplo.com', senha: 'senha-forte-1', slug: 'rafa' };

  let r = await chamar('conta/criar', 'POST', dados);
  assert.equal(r.status, 400);
  assert.match(r.corpo.erro, /Termos de uso/);
  r = await chamar('conta/criar', 'POST', { ...dados, aceiteTermos: 'sim' });
  assert.equal(r.status, 400, 'só aceita true');

  r = await chamar('conta/criar', 'POST', { ...dados, aceiteTermos: true });
  assert.equal(r.status, 200);
  const conta = env.DB.sqlite.prepare('SELECT termos_versao, termos_aceitos_em FROM personais').get();
  assert.equal(conta.termos_versao, VERSAO_TERMOS);
  assert.ok(conta.termos_aceitos_em);
  assert.equal((await chamar('painel')).corpo.personal.termosPendentes, false);

  // Conta criada antes dos termos: o painel pede o aceite
  env.DB.sqlite.exec('UPDATE personais SET termos_versao = NULL, termos_aceitos_em = NULL');
  assert.equal((await chamar('painel')).corpo.personal.termosPendentes, true);
  assert.equal((await chamar('conta/termos', 'POST', {})).status, 400);
  r = await chamar('conta/termos', 'POST', { aceite: true });
  assert.equal(r.corpo.versao, VERSAO_TERMOS);
  assert.equal((await chamar('painel')).corpo.personal.termosPendentes, false);

  // Também funciona com o teste vencido (o aceite não depende do plano)
  env.DB.sqlite.exec("UPDATE personais SET termos_versao = NULL, acesso_ate = '2020-01-01T00:00:00.000Z'");
  assert.equal((await chamar('painel')).status, 402);
  assert.equal((await chamar('conta/termos', 'POST', { aceite: true })).status, 200);
  esquecerBanco();
});

test('autorizações do aluno: saúde guarda a data e pode ser retirada; imagem também', async () => {
  esquecerBanco();
  const env = { DB: bancoFalso() };
  const personal = cliente(env);
  const aluno = cliente(env);
  await personal.chamar('conta/criar', 'POST', { nome: 'Rafa Lima', email: 'rafa@exemplo.com', senha: 'senha-forte-1', slug: 'rafa', aceiteTermos: true });
  await personal.chamar('conta/agenda/uso', 'PUT', { usa: false });
  assert.equal((await aluno.chamar('convite/rafa', 'POST', { nome: 'Ana Souza', whatsapp: '62911112222', aceite: true, anamnese: anamnese() })).status, 200);

  let r = await personal.chamar('painel');
  const ana = r.corpo.alunos.find((x) => x.nome === 'Ana Souza');
  assert.equal(ana.anamnese.saude, true);
  assert.ok(ana.anamnese.consentimentoSaudeEm, 'data do consentimento registrada');
  assert.ok(ana.anamnese.alertas.length > 0);

  // O aluno retirou a autorização: respostas de saúde apagadas, datas mantidas
  r = await personal.chamar(`alunos/${ana.id}/saude`, 'DELETE');
  assert.equal(r.status, 200);
  const guardado = JSON.parse(env.DB.sqlite.prepare('SELECT anamnese FROM alunos WHERE id = ?').get(ana.id).anamnese);
  for (const id of ['lesao', 'condicoes', 'sinais', 'remedio', 'liberacao']) assert.equal(guardado.respostas[id], undefined, id);
  assert.equal(guardado.detalhes.lesao, undefined);
  assert.equal(guardado.detalhes.remedio, undefined);
  assert.equal(guardado.respostas.objetivos[0], 'Emagrecer', 'o resto da anamnese fica');
  assert.ok(guardado.saudeRetiradaEm);
  r = await personal.chamar('painel');
  const depois = r.corpo.alunos.find((x) => x.id === ana.id).anamnese;
  assert.equal(depois.saude, false);
  assert.equal(depois.alertas.length, 0);
  assert.ok(depois.saudeRetiradaEm);
  r = await personal.chamar(`alunos/${ana.id}/mensalidades`);
  const saude = r.corpo.anamnese.etapas.find((e) => e.etapa === 'Saúde');
  assert.match(saude.itens[0].resposta, /retirou a autorização/);
  assert.equal((await personal.chamar(`alunos/${ana.id}/saude`, 'DELETE')).status, 400, 'nada mais para retirar');

  // Imagem: autorização dada no aceite da proposta e retirada depois
  const pid = env.DB.sqlite.prepare('SELECT id FROM personais').get().id;
  const { lastInsertRowid } = env.DB.sqlite
    .prepare(
      "INSERT INTO propostas (personal_id, token, nome, modalidade, conteudo, criado_em, valida_ate, aceita_em, aceite_nome, aceite_cpf, aceite_imagem) VALUES (?, 'tok123', 'Ana Souza', 'presencial', '{}', '2026-12-01', '2026-12-31', '2026-12-02T10:00:00Z', 'Ana Souza', '52998224725', 1)"
    )
    .run(pid);
  const propostaId = Number(lastInsertRowid);
  assert.equal((await personal.chamar(`propostas/${propostaId}/imagem`, 'DELETE')).status, 200);
  const prop = env.DB.sqlite.prepare('SELECT aceite_imagem, imagem_retirada_em FROM propostas WHERE id = ?').get(propostaId);
  assert.equal(prop.aceite_imagem, 0);
  assert.ok(prop.imagem_retirada_em);
  assert.equal((await personal.chamar(`propostas/${propostaId}/imagem`, 'DELETE')).status, 400);

  // Outro personal não mexe nas autorizações dos alunos dos outros
  const outro = cliente(env);
  await outro.chamar('conta/criar', 'POST', { nome: 'Bia', email: 'bia@exemplo.com', senha: 'senha-forte-2', slug: 'bia', aceiteTermos: true });
  assert.equal((await outro.chamar(`alunos/${ana.id}/saude`, 'DELETE')).status, 404);
  esquecerBanco();
});

test('exportação: planilhas e cópia completa, sem segredos, mesmo com o plano vencido', async () => {
  esquecerBanco();
  const env = { DB: bancoFalso() };
  const personal = cliente(env);
  const aluno = cliente(env);
  await personal.chamar('conta/criar', 'POST', { nome: 'Rafa Lima', email: 'rafa@exemplo.com', senha: 'senha-forte-1', slug: 'rafa', aceiteTermos: true });
  await personal.chamar('conta/agenda/uso', 'PUT', { usa: false });
  let r = await personal.chamar('alunos', 'POST', { nome: 'Carla; "Ca" Dias', whatsapp: '62922223333', valor: 25000, diaVenc: 10 });
  assert.equal(r.status, 200);
  await aluno.chamar('convite/rafa', 'POST', { nome: 'Ana Souza', whatsapp: '62911112222', aceite: true, anamnese: anamnese() });

  // Sem login, nada sai
  assert.equal((await aluno.chamar('conta/exportar?formato=completo')).status, 401);

  r = await personal.chamar('conta/exportar?formato=alunos');
  assert.equal(r.status, 200);
  assert.match(r.tipo, /text\/csv/);
  assert.match(r.anexo, /attachment; filename="renova-ai-alunos-\d{4}-\d{2}-\d{2}\.csv"/);
  assert.ok(r.corpo.startsWith('﻿Nome;WhatsApp;'), 'BOM e cabeçalho');
  assert.match(r.corpo, /"Carla; ""Ca"" Dias";\(62\) 922223333;Presencial;Mensalidade;Ativo;250,00;10;/);
  assert.match(r.corpo, /Ana Souza;\(62\) 911112222;.*Cadastro a confirmar/);

  r = await personal.chamar('conta/exportar?formato=pagamentos');
  assert.equal(r.status, 200);
  assert.ok(r.corpo.startsWith('﻿Aluno;Tipo;Referência;Vencimento;'));
  assert.match(r.corpo, /Mensalidade;\d{2}\/\d{4};\d{2}\/\d{2}\/\d{4};250,00;Em (aberto|atraso)/);

  r = await personal.chamar('conta/exportar?formato=completo');
  assert.equal(r.status, 200);
  const tudo = JSON.parse(r.corpo);
  assert.equal(tudo.personal.email, 'rafa@exemplo.com');
  assert.equal(tudo.personal.termos.versao, VERSAO_TERMOS);
  assert.equal(tudo.alunos.length, 2);
  assert.equal(tudo.alunos.find((x) => x.nome === 'Ana Souza').anamnese.respostas.lesao, 'Sim', 'anamnese completa vai junto');
  assert.ok(tudo.mensalidades.length >= 1);
  for (const segredo of ['senha_hash', 'senha_sal', 'recuperacao_hash', '"token"']) assert.ok(!r.corpo.includes(segredo), segredo);

  assert.equal((await personal.chamar('conta/exportar?formato=outro')).status, 400);

  // Plano vencido: o painel trava, mas a exportação continua disponível
  env.DB.sqlite.exec("UPDATE personais SET acesso_ate = '2020-01-01T00:00:00.000Z'");
  assert.equal((await personal.chamar('painel')).status, 402);
  assert.equal((await personal.chamar('conta/exportar?formato=alunos')).status, 200);
  esquecerBanco();
});

test('CSV: separador ponto e vírgula, aspas escapadas e quebra de linha do Windows', () => {
  const csv = montarCSV(['A', 'B'], [['x;y', 'diz "oi"'], ['linha\nnova', null]]);
  assert.equal(csv, '﻿A;B\r\n"x;y";"diz ""oi"""\r\n"linha\nnova";\r\n');
});
