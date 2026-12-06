// O personal apaga a própria conta (com registro para a administração) e as cópias de segurança semanais.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bancoFalso } from './banco-falso.js';
import { atenderApi } from '../src/api.js';
import { esquecerBanco } from '../lib/banco.js';
import { fazerBackup, listarBackups, backupParaSQL, MANTER } from '../lib/backup.js';

// KV em memória com a mesma interface usada pelo app (put com metadata, get, list por prefixo, delete).
function kvFalso() {
  const dados = new Map();
  return {
    dados,
    put: async (k, v, o = {}) => { dados.set(k, { v, metadata: o.metadata }); },
    get: async (k) => dados.get(k)?.v ?? null,
    delete: async (k) => { dados.delete(k); },
    list: async ({ prefix = '' } = {}) => ({
      keys: [...dados.entries()].filter(([k]) => k.startsWith(prefix)).map(([name, x]) => ({ name, metadata: x.metadata })),
      list_complete: true,
    }),
  };
}

function cliente(env) {
  let cookie = '';
  const chamar = async (caminho, metodo = 'GET', dados) => {
    const r = await atenderApi(
      new Request('https://renova.exemplo/api/' + caminho, { method: metodo, headers: { 'content-type': 'application/json', cookie }, body: dados ? JSON.stringify(dados) : undefined }),
      env,
      caminho.split('?')[0].split('/')
    );
    const c = r.headers.get('set-cookie');
    if (c) cookie = c.split(';')[0];
    const anexo = r.headers.get('content-disposition');
    return { status: r.status, anexo, corpo: anexo ? await r.text() : await r.json() };
  };
  return { chamar };
}

const novaConta = (c, slug) =>
  c.chamar('conta/criar', 'POST', { nome: `${slug} Lima`, email: `${slug}@exemplo.com`, senha: 'senha-forte-1', slug, aceiteTermos: true });

test('o personal apaga a própria conta: some tudo dele e dos alunos, fica o registro para a administração', async () => {
  esquecerBanco();
  const env = { DB: bancoFalso(), ADMIN_KEY: 'chave-de-administracao-de-teste-123' };
  const sql = env.DB.sqlite;
  const rafa = cliente(env);
  const bia = cliente(env);
  await novaConta(rafa, 'rafa');
  await novaConta(bia, 'bia');
  await rafa.chamar('conta/agenda/uso', 'PUT', { usa: false });
  await bia.chamar('conta/agenda/uso', 'PUT', { usa: false });
  const aluno = (await rafa.chamar('alunos', 'POST', { nome: 'Carla Dias', whatsapp: '62922223333', valor: 25000, diaVenc: 10 })).corpo;
  await rafa.chamar('painel'); // gera a mensalidade do mês
  await bia.chamar('alunos', 'POST', { nome: 'Davi Reis', whatsapp: '62944445555', valor: 30000, diaVenc: 5 });
  const rafaId = sql.prepare("SELECT id FROM personais WHERE slug = 'rafa'").get().id;
  // Um pagamento da assinatura do app, que precisa continuar guardado (obrigação fiscal)
  sql.prepare("INSERT INTO assinatura_pagamentos (personal_id, plano, metodo, valor, status, criado_em, aprovado_em) VALUES (?, 'mensal', 'pix', 2366, 'aprovado', '2026-12-01', '2026-12-01')").run(rafaId);
  sql.prepare("INSERT INTO assinaturas_recorrentes (personal_id, plano, valor, status, criado_em) VALUES (?, 'mensal', 2490, 'ativa', '2026-12-01')").run(rafaId);

  // Sem confirmar ou com a senha errada, nada acontece
  assert.equal((await rafa.chamar('conta/excluir', 'POST', { senha: 'senha-forte-1' })).status, 400);
  let r = await rafa.chamar('conta/excluir', 'POST', { senha: 'errada-123', confirmo: true });
  assert.equal(r.status, 400);
  assert.match(r.corpo.erro, /Senha incorreta/);
  assert.equal((await rafa.chamar('painel')).status, 200, 'continua logado depois da senha errada');

  r = await rafa.chamar('conta/excluir', 'POST', { senha: 'senha-forte-1', confirmo: true, motivo: 'Achei caro', detalhe: '  Muito   caro para mim ' });
  assert.equal(r.status, 200);
  assert.equal((await rafa.chamar('painel')).status, 401, 'sessão encerrada');
  assert.equal((await rafa.chamar('conta/entrar', 'POST', { email: 'rafa@exemplo.com', senha: 'senha-forte-1' })).status, 401, 'a conta não existe mais');

  const conta = (t, coluna = 'personal_id') => sql.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE ${coluna} = ?`).get(rafaId).n;
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM personais WHERE id = ?').get(rafaId).n, 0);
  for (const t of ['alunos', 'propostas', 'frases', 'sessoes', 'assinaturas_recorrentes', 'comprovantes', 'pagadores']) assert.equal(conta(t), 0, t);
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM pagamentos WHERE aluno_id = ?').get(aluno.id).n, 0, 'mensalidades dos alunos apagadas');
  assert.equal(conta('assinatura_pagamentos'), 1, 'pagamentos da assinatura ficam');
  // A outra conta não foi tocada
  assert.equal((await bia.chamar('painel')).corpo.alunos.length, 1);

  // Registro para a administração: só o mínimo
  const x = sql.prepare('SELECT * FROM contas_excluidas').get();
  assert.equal(x.nome, 'rafa');
  assert.equal(x.email, 'r***@exemplo.com');
  assert.equal(x.alunos, 1);
  assert.equal(x.motivo, 'Achei caro');
  assert.equal(x.detalhe, 'Muito caro para mim');
  assert.equal(x.situacao, 'teste');

  const adm = cliente(env);
  await adm.chamar('admin/entrar', 'POST', { chave: env.ADMIN_KEY });
  r = await adm.chamar('admin/resumo');
  assert.equal(r.corpo.exclusoes.total, 1);
  assert.equal(r.corpo.exclusoes.ultimos30, 1);
  assert.equal(r.corpo.exclusoes.recentes[0].email, 'r***@exemplo.com');
  assert.equal(r.corpo.usuarios.total, 1);
  r = await adm.chamar('admin/pagamentos');
  assert.equal(r.corpo.pagamentos.length, 1);
  assert.deepEqual(r.corpo.pagamentos[0].personal, { id: rafaId, nome: 'Conta excluída', email: '', excluida: true });
  esquecerBanco();
});

test('apagar a conta funciona com o teste vencido e ignora motivo fora da lista', async () => {
  esquecerBanco();
  const env = { DB: bancoFalso() };
  const rafa = cliente(env);
  await novaConta(rafa, 'rafa');
  env.DB.sqlite.exec("UPDATE personais SET acesso_ate = '2020-01-01T00:00:00.000Z'");
  assert.equal((await rafa.chamar('painel')).status, 402);
  assert.equal((await rafa.chamar('conta/excluir', 'POST', { senha: 'senha-forte-1', confirmo: true, motivo: 'qualquer coisa' })).status, 200);
  const x = env.DB.sqlite.prepare('SELECT motivo, situacao FROM contas_excluidas').get();
  assert.equal(x.motivo, null);
  assert.equal(x.situacao, 'teste_encerrado');
  esquecerBanco();
});

test('cópia de segurança: arquivo por semana, guarda as 8 mais recentes, sem sessões, e volta como SQL', async () => {
  esquecerBanco();
  const env = { DB: bancoFalso(), BACKUPS: kvFalso(), ADMIN_KEY: 'chave-de-administracao-de-teste-123' };
  const rafa = cliente(env);
  await novaConta(rafa, 'rafa');
  await rafa.chamar('conta/agenda/uso', 'PUT', { usa: false });
  await rafa.chamar('alunos', 'POST', { nome: "Joana D'Arc", whatsapp: '62922223333', valor: 25000, diaVenc: 10 });

  const r = await fazerBackup(env, new Date('2026-12-13T06:00:00Z'));
  assert.equal(r.ok, true);
  assert.equal(r.chave, 'backup-2026-12-13');
  const copia = JSON.parse(await env.BACKUPS.get('backup-2026-12-13'));
  assert.equal(copia.app, 'renova-ai');
  assert.equal(copia.tabelas.alunos[0].nome, "Joana D'Arc");
  assert.equal(copia.tabelas.sessoes, undefined, 'sessões ficam de fora');
  assert.equal(copia.tabelas.admin_sessoes, undefined);
  assert.ok(copia.tabelas.personais[0].senha_hash, 'a cópia é do banco inteiro');

  // Semanas seguintes: cada uma é um arquivo novo; passando de 8, as mais antigas saem
  for (let semana = 1; semana <= 9; semana++) await fazerBackup(env, new Date(Date.parse('2026-12-13T06:00:00Z') + semana * 7 * 86400000));
  const lista = await listarBackups(env);
  assert.equal(lista.length, MANTER);
  assert.equal(lista[0].data, '2027-02-14', 'mais recente primeiro');
  assert.ok(!lista.some((b) => b.data === '2026-12-13'), 'a mais antiga foi apagada');
  assert.ok(lista[0].tamanho > 0 && lista[0].linhas > 0);

  // Administração: lista, cópia na hora e download
  const adm = cliente(env);
  await adm.chamar('admin/entrar', 'POST', { chave: env.ADMIN_KEY });
  let a = await adm.chamar('admin/backups');
  assert.equal(a.corpo.configurado, true);
  assert.equal(a.corpo.backups.length, MANTER);
  assert.equal(a.corpo.ultimo.ok, true);
  a = await adm.chamar('admin/backups', 'POST', {});
  assert.equal(a.status, 200);
  a = await adm.chamar('admin/backups/' + lista[0].data);
  assert.match(a.anexo, /renova-ai-backup-2027-02-14\.json/);
  assert.equal(JSON.parse(a.corpo).app, 'renova-ai');
  assert.equal((await adm.chamar('admin/backups/2000-01-01')).status, 404);
  assert.equal((await rafa.chamar('admin/backups')).status, 401, 'só a administração');
  assert.equal((await adm.chamar('admin/resumo')).corpo.backup.ultimo.ok, true);

  // Restaurar: o SQL gerado recria os dados num banco novo
  const sqlTexto = backupParaSQL(copia);
  assert.match(sqlTexto, /INSERT INTO "alunos" .*'Joana D''Arc'/);
  esquecerBanco();
  const outro = { DB: bancoFalso() };
  await cliente(outro).chamar('conta/entrar', 'POST', { email: 'x@x.com', senha: 'x' }); // cria as tabelas
  outro.DB.sqlite.exec(sqlTexto);
  assert.equal(outro.DB.sqlite.prepare('SELECT nome FROM alunos').get().nome, "Joana D'Arc");
  assert.equal(outro.DB.sqlite.prepare('SELECT email FROM personais').get().email, 'rafa@exemplo.com');
  esquecerBanco();
});

test('cópia de segurança aparece na lista na hora, mesmo com a listagem do KV atrasada', async () => {
  esquecerBanco();
  const kv = kvFalso();
  kv.list = async () => ({ keys: [], list_complete: true }); // como o KV logo depois de gravar
  const env = { DB: bancoFalso(), BACKUPS: kv };
  await cliente(env).chamar('conta/entrar', 'POST', { email: 'x@x.com', senha: 'x' }); // cria as tabelas
  await fazerBackup(env, new Date('2026-12-06T21:00:00Z'));
  let lista = await listarBackups(env);
  assert.equal(lista.length, 1);
  assert.equal(lista[0].data, '2026-12-06');
  assert.ok(lista[0].tamanho > 0);
  // Outra no mesmo dia substitui a do dia; em outro dia, entra uma nova
  await fazerBackup(env, new Date('2026-12-06T22:00:00Z'));
  await fazerBackup(env, new Date('2026-12-13T06:00:00Z'));
  lista = await listarBackups(env);
  assert.deepEqual(lista.map((b) => b.data), ['2026-12-13', '2026-12-06']);
  assert.equal(lista[1].criadoEm, '2026-12-06T22:00:00.000Z');
  esquecerBanco();
});

test('cópia de segurança sem o KV ligado: registra a falha para a administração ver', async () => {
  esquecerBanco();
  const env = { DB: bancoFalso() };
  await cliente(env).chamar('conta/entrar', 'POST', { email: 'x@x.com', senha: 'x' }); // cria as tabelas
  const r = await fazerBackup(env);
  assert.equal(r.ok, false);
  assert.match(r.erro, /BACKUPS/);
  const ultimo = JSON.parse(env.DB.sqlite.prepare("SELECT valor FROM meta WHERE chave = 'ultimo_backup'").get().valor);
  assert.equal(ultimo.ok, false);
  esquecerBanco();
});
