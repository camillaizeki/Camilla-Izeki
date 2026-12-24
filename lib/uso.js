// Contador próprio de uso do app: só quantas vezes cada tela foi aberta por dia.
// Não guarda quem abriu, IP, aparelho nem código de aluno, e não usa cookies.
export const TELAS = {
  'painel:inicio': 'Início', 'painel:alunos': 'Alunos', 'painel:agenda': 'Agenda', 'painel:novos': 'Novos', 'painel:arte': 'Conquista', 'painel:conta': 'Conta',
  'aluno:trilha': 'Trilha', 'aluno:pix': 'Pagamento por Pix', 'aluno:arte': 'Imagem da conquista',
  'aluno:convite': 'Cadastro pelo convite', 'aluno:proposta': 'Proposta',
};

export async function contarUso(db, tela, dia) {
  if (!Object.hasOwn(TELAS, tela)) return false;
  await db.prepare('INSERT INTO uso (dia, tela, total) VALUES (?, ?, 1) ON CONFLICT (dia, tela) DO UPDATE SET total = total + 1').bind(dia, tela).run();
  return true;
}

// Total de cada tela no período, da mais aberta para a menos. Telas sem abertura entram com zero.
export async function lerUso(db, desde) {
  const r = (await db.prepare('SELECT tela, SUM(total) AS total FROM uso WHERE dia >= ? GROUP BY tela').bind(desde).all()).results || [];
  const total = new Map(r.map((l) => [l.tela, l.total]));
  const grupo = (prefixo) => Object.entries(TELAS).filter(([t]) => t.startsWith(prefixo)).map(([t, nome]) => ({ nome, total: total.get(t) || 0 })).sort((a, b) => b.total - a.total);
  return { painel: grupo('painel:'), alunos: grupo('aluno:') };
}
