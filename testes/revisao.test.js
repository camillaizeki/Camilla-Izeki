// Correções da revisão de dezembro/2026: pausa, lançamento de vários meses, vencimento no fim do mês,
// planilha de pagamentos, conferência do WhatsApp no convite, registros de acesso e cópia sem fotos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bancoFalso } from './banco-falso.js';
import { atenderApi } from '../src/api.js';
import { esquecerBanco, prepararBanco } from '../lib/banco.js';
import { hojeBR, chaveMes, somaMes, dataISO } from '../lib/jornada.js';
import { fazerBackup, backupParaSQL } from '../lib/backup.js';
import { avisosDoDia } from '../lib/avisos.js';

function cliente(env, ip = '200.1.2.3') {
  let cookie = '';
  const chamar = async (caminho, metodo = 'GET', dados) => {
    const r = await atenderApi(
      new Request('https://renova.exemplo/api/' + caminho, {
        method: metodo,
        headers: { 'content-type': 'application/json', cookie, 'cf-connecting-ip': ip, 'user-agent': 'teste' },
        body: dados ? JSON.stringify(dados) : undefined,
      }),
      env,
      caminho.split('?')[0].split('/')
    );
    const c = r.headers.get('set-cookie');
    if (c) cookie = c.split(';')[0];
    const anexo = r.headers.get('content-disposition');
    return { status: r.status, corpo: anexo ? await r.text() : await r.json() };
  };
  return { chamar };
}

async function preparar() {
  esquecerBanco();
  const env = { DB: bancoFalso() };
  const c = cliente(env);
  await c.chamar('conta/criar', 'POST', { nome: 'Rafa Lima', email: 'rafa@exemplo.com', senha: 'senha-forte-1', slug: 'rafa', aceiteTermos: true });
  await c.chamar('conta/modalidades', 'PUT', { modalidades: 'presencial' });
  await c.chamar('conta/agenda/uso', 'PUT', { usa: false });
  return { env, c, sql: env.DB.sqlite };
}

const h = hojeBR();
const mesAtual = chaveMes(h.ano, h.mes);
const hoje = dataISO(h);

test('"Voltar a cobrar" um mês em pausa: o mês passa a ser cobrado e não volta sozinho para pausa', async () => {
  const { c } = await preparar();
  const { corpo } = await c.chamar('alunos', 'POST', { nome: 'Carla Dias', whatsapp: '62999990001', modo: 'mensal', valor: 20000, diaVenc: 31 }); // último dia do mês: nunca está atrasado, seja qual for o dia do teste
  await c.chamar(`alunos/${corpo.id}/pausas`, 'POST', { inicio: `${mesAtual}-01`, fim: null, cobrar: false });
  const mes = async () => (await c.chamar(`alunos/${corpo.id}/mensalidades`)).corpo.mensalidades.find((m) => m.mes === mesAtual);
  assert.equal((await mes()).situacao, 'pausado');

  assert.equal((await c.chamar(`alunos/${corpo.id}/mensalidades/${mesAtual}`, 'POST', { acao: 'reabrir' })).status, 200);
  assert.equal((await mes()).situacao, 'pendente');
  await c.chamar('painel'); // abrir o painel sincroniza as mensalidades de novo
  assert.equal((await mes()).situacao, 'pendente');

  // Mexer na pausa também não desfaz o pedido do personal
  const pausa = (await c.chamar('painel')).corpo.alunos[0].pausas[0];
  await c.chamar(`alunos/${corpo.id}/pausas/${pausa.id}`, 'PUT', { inicio: `${mesAtual}-01`, fim: null, cobrar: false });
  assert.equal((await mes()).situacao, 'pendente');
});

test('lançar vários meses não sobrescreve um mês que já estava pago', async () => {
  const { c } = await preparar();
  const { corpo } = await c.chamar('alunos', 'POST', { nome: 'Bruno Lima', whatsapp: '62999990002', modo: 'mensal', valor: 30000, diaVenc: 10 });
  await c.chamar(`alunos/${corpo.id}/mensalidades/${mesAtual}`, 'POST', { acao: 'pagar', valor: 30000 });
  const proximo = somaMes(mesAtual, 1);
  const r = await c.chamar(`alunos/${corpo.id}/mensalidades/${mesAtual}`, 'POST', { acao: 'pagar', valor: 25000, data: '2026-01-15', seNaoPago: true });
  assert.equal(r.corpo.jaPago, true);
  await c.chamar(`alunos/${corpo.id}/mensalidades/${proximo}`, 'POST', { acao: 'pagar', valor: 25000, data: hoje, seNaoPago: true });
  const lista = (await c.chamar(`alunos/${corpo.id}/mensalidades`)).corpo.mensalidades;
  const doMes = lista.find((m) => m.mes === mesAtual);
  assert.equal(doMes.valorRecebido, 30000); // não mudou
  assert.equal(doMes.recebidoEm, hoje);
  assert.equal(lista.find((m) => m.mes === proximo).situacao, 'pago');
  // "Corrigir" (sem seNaoPago) continua podendo mudar o valor
  await c.chamar(`alunos/${corpo.id}/mensalidades/${mesAtual}`, 'POST', { acao: 'pagar', valor: 28000 });
  assert.equal((await c.chamar(`alunos/${corpo.id}/mensalidades`)).corpo.mensalidades.find((m) => m.mes === mesAtual).valorRecebido, 28000);
});

test('trocar o vencimento para dia 31 na edição vence no último dia dos meses curtos', async () => {
  const { c, sql } = await preparar();
  const { corpo } = await c.chamar('alunos', 'POST', { nome: 'Ana Souza', whatsapp: '62999990003', modo: 'mensal', valor: 25000, diaVenc: 28 });
  // Mensalidade em aberto de um mês curto, ainda dentro do prazo
  const curto = h.mes === 2 ? mesAtual : `${h.ano + 1}-02`;
  sql.prepare("INSERT INTO pagamentos (aluno_id, mes, status, valor_previsto, vencimento) VALUES (?, ?, 'aberto', 25000, ?)").run(corpo.id, curto, `${curto}-28`);
  await c.chamar(`alunos/${corpo.id}`, 'PUT', { modo: 'mensal', valor: 26000, diaVenc: 31, status: 'ativo' });
  const linha = sql.prepare('SELECT vencimento, valor_previsto FROM pagamentos WHERE aluno_id = ? AND mes = ?').get(corpo.id, curto);
  const ultimo = new Date(Date.UTC(Number(curto.slice(0, 4)), 2, 0)).getUTCDate();
  assert.equal(linha.vencimento, `${curto}-${ultimo}`);
  assert.equal(linha.valor_previsto, 26000);
});

test('versão 15 do banco: vencimentos com dia inexistente passam para o último dia do mês; os válidos não mudam', async () => {
  const db = bancoFalso();
  esquecerBanco();
  await prepararBanco(db);
  db.sqlite.exec(`
    INSERT INTO pagamentos (aluno_id, mes, status, vencimento) VALUES
      (1, '2026-02', 'aberto', '2026-02-31'), (1, '2026-04', 'aberto', '2026-04-31'), (1, '2028-02', 'aberto', '2028-02-29'),
      (1, '2026-03', 'aberto', '2026-03-31'), (1, '2026-05', 'confirmado', '2026-05-05'), (1, '2026-06', 'anterior', NULL);
    UPDATE meta SET valor = '14' WHERE chave = 'versao';
  `);
  esquecerBanco();
  await prepararBanco(db);
  const v = Object.fromEntries(db.sqlite.prepare('SELECT mes, vencimento FROM pagamentos').all().map((x) => [x.mes, x.vencimento]));
  assert.deepEqual(v, { '2026-02': '2026-02-28', '2026-04': '2026-04-30', '2028-02': '2028-02-29', '2026-03': '2026-03-31', '2026-05': '2026-05-05', '2026-06': null });
  assert.equal(db.sqlite.prepare("SELECT valor FROM meta WHERE chave = 'versao'").get().valor, '17');
});

test('planilha de pagamentos: mês antes do controle e mês em pausa não aparecem como atraso', async () => {
  const { c } = await preparar();
  const inicio = `${somaMes(mesAtual, -2)}-10`;
  const { corpo } = await c.chamar('alunos', 'POST', { nome: 'Dani Rocha', whatsapp: '62999990004', modo: 'mensal', valor: 20000, diaVenc: 10, dataInicio: inicio });
  await c.chamar(`alunos/${corpo.id}/pausas`, 'POST', { inicio: `${mesAtual}-01`, fim: null, cobrar: false });
  const csv = (await c.chamar('conta/exportar?formato=pagamentos')).corpo;
  const linhas = csv.split('\r\n').filter((l) => l.startsWith('Dani'));
  assert.ok(linhas.length >= 3);
  assert.ok(!linhas.some((l) => l.includes('Em atraso')), csv);
  assert.ok(linhas.some((l) => l.includes('Antes do controle pelo app')));
  assert.ok(linhas.some((l) => l.includes('Em pausa (não cobrado)')));
});

test('convite: o WhatsApp é conferido antes da anamnese (formato e já cadastrado)', async () => {
  const { env, c } = await preparar();
  const aluno = cliente(env, '201.0.0.1');
  assert.equal((await aluno.chamar('convite/rafa/verificar', 'POST', { whatsapp: '(62) 99999-0005' })).status, 200);
  const curto = await aluno.chamar('convite/rafa/verificar', 'POST', { whatsapp: '9999' });
  assert.equal(curto.status, 400);
  assert.match(curto.corpo.erro, /WhatsApp/);
  await c.chamar('alunos', 'POST', { nome: 'Eva Paz', whatsapp: '62999990005', modo: 'mensal', valor: 20000, diaVenc: 5 });
  const repetido = await aluno.chamar('convite/rafa/verificar', 'POST', { whatsapp: '(62) 999990005' });
  assert.equal(repetido.status, 409);
  assert.match(repetido.corpo.erro, /já está cadastrado/);
  // O cadastro em si continua funcionando, sem horário nem anamnese
  await c.chamar('conta/anamnese', 'PUT', { ativa: false });
  const r = await aluno.chamar('convite/rafa', 'POST', { nome: 'Lucas Novo', whatsapp: '62999990006', aceite: true, tipo: 'novo', modalidade: 'presencial', horarios: [] });
  assert.equal(r.status, 200);
  assert.match(r.corpo.token, /^[0-9a-f]{24}$/);
});

test('registros de acesso: entrar, criar conta e painel (no máximo 1 por hora por IP); ficam após apagar a conta e saem após 6 meses', async () => {
  const { env, c, sql } = await preparar();
  await c.chamar('painel');
  await c.chamar('painel');
  const outro = cliente(env, '177.9.9.9');
  await outro.chamar('conta/entrar', 'POST', { email: 'rafa@exemplo.com', senha: 'senha-forte-1' });
  await outro.chamar('painel');
  const linhas = sql.prepare('SELECT evento, ip, agente FROM acessos ORDER BY id').all().map((x) => `${x.evento}@${x.ip}`);
  assert.deepEqual(linhas, ['criar_conta@200.1.2.3', 'painel@200.1.2.3', 'entrar@177.9.9.9', 'painel@177.9.9.9']);

  // Entram na cópia completa dos dados
  const tudo = JSON.parse((await c.chamar('conta/exportar?formato=completo')).corpo);
  assert.equal(tudo.registrosDeAcesso.length, 4);

  // Apagar a conta: os registros ficam (obrigação legal), com o da própria exclusão
  await c.chamar('conta/excluir', 'POST', { senha: 'senha-forte-1', confirmo: true });
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM personais').get().n, 0);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM acessos WHERE evento = 'excluir_conta'").get().n, 1);

  // A rotina diária apaga o que passou de 6 meses
  sql.prepare("UPDATE acessos SET em = '2020-01-01T00:00:00.000Z' WHERE evento = 'criar_conta'").run();
  await avisosDoDia(env);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM acessos WHERE evento = 'criar_conta'").get().n, 0);
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM acessos').get().n, 4);
});

test('cópia de segurança sem as fotos; a restauração mantém as fotos que estão no banco', async () => {
  const { env, c, sql } = await preparar();
  const kv = new Map();
  env.BACKUPS = {
    put: async (k, v) => kv.set(k, v),
    get: async (k) => kv.get(k) ?? null,
    delete: async (k) => kv.delete(k),
    list: async () => ({ keys: [...kv.keys()].map((name) => ({ name })), list_complete: true }),
  };
  const foto = 'data:image/jpeg;base64,' + 'A'.repeat(400);
  await c.chamar('foto', 'PUT', { foto });
  const r = await fazerBackup(env);
  assert.equal(r.ok, true);
  const copia = JSON.parse(kv.get(r.chave));
  assert.equal(copia.tabelas.personais.length, 1);
  assert.ok(!('foto' in copia.tabelas.personais[0]));
  assert.ok(!kv.get(r.chave).includes('AAAAAAAAAA'));

  // Restaura sobre o banco atual: o nome volta ao da cópia, a foto continua
  sql.prepare("UPDATE personais SET nome = 'Nome Mudado'").run();
  sql.exec(backupParaSQL(copia));
  const p = sql.prepare('SELECT nome, foto FROM personais').get();
  assert.equal(p.nome, 'Rafa Lima');
  assert.equal(p.foto, foto);
});
