// Cópia de segurança semanal do banco (D1), guardada no KV da Cloudflare (binding BACKUPS).
// Cada semana vira um arquivo próprio ("backup-AAAA-MM-DD"); ficam as 8 mais recentes e as mais antigas são apagadas.
// Para restaurar: baixe a cópia na administração e siga o README (scripts/restaurar-backup.mjs).

export const MANTER = 8; // semanas guardadas
const PREFIXO = 'backup-';
const LIMITE_KV = 24 * 1024 * 1024; // o KV aceita até 25 MiB por arquivo
// Sessões não entram: são temporárias e, restauradas, só fariam todo mundo continuar logado.
const FORA = new Set(['sessoes', 'admin_sessoes']);
// A foto do personal também fica fora: é a parte mais pesada do banco e faria a cópia passar do limite do KV.
// Na restauração, as fotos que estão no banco naquele momento são mantidas (veja backupParaSQL).
const COLUNAS_FORA = { personais: ['foto'] };
const semColunasFora = (tabela, linha) => {
  const fora = COLUNAS_FORA[tabela];
  if (!fora) return linha;
  const copia = { ...linha };
  for (const c of fora) delete copia[c];
  return copia;
};

const tabelaDoApp = (nome) => !nome.startsWith('sqlite_') && !nome.startsWith('_cf_') && !nome.startsWith('d1_') && !FORA.has(nome);

async function registrar(db, resultado) {
  await db
    .prepare("INSERT INTO meta (chave, valor) VALUES ('ultimo_backup', ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor")
    .bind(JSON.stringify(resultado))
    .run();
}

export async function fazerBackup(env, agora = new Date()) {
  const db = env.DB;
  const em = agora.toISOString();
  try {
    if (!env.BACKUPS) throw new Error('O armazenamento das cópias (binding BACKUPS) não está ligado.');
    const nomes = ((await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all()).results || [])
      .map((t) => t.name)
      .filter(tabelaDoApp);
    const tabelas = {};
    let linhas = 0;
    for (const nome of nomes) {
      const r = ((await db.prepare(`SELECT * FROM "${nome}"`).all()).results || []).map((linha) => semColunasFora(nome, linha));
      tabelas[nome] = r;
      linhas += r.length;
    }
    const texto = JSON.stringify({ app: 'renova-ai', criadoEm: em, tabelas });
    if (texto.length > LIMITE_KV) throw new Error(`A cópia passou de 24 MB (${Math.round(texto.length / 1048576)} MB). Hora de guardar as cópias no R2.`);
    const chave = PREFIXO + em.slice(0, 10);
    const info = { criadoEm: em, tamanho: texto.length, linhas, tabelas: nomes.length };
    await env.BACKUPS.put(chave, texto, { metadata: info });
    // A lista fica no banco: a listagem do KV demora até um minuto para mostrar um arquivo novo.
    // Guarda as mais recentes; a cópia de hoje substitui só a de hoje, se já existir.
    const lista = [{ chave, data: chave.slice(PREFIXO.length), ...info }, ...(await listarBackups(env)).filter((b) => b.chave !== chave)]
      .sort((a, b) => (a.chave < b.chave ? 1 : -1));
    for (const antiga of lista.slice(MANTER)) await env.BACKUPS.delete(antiga.chave);
    await guardarLista(db, lista.slice(0, MANTER));
    const resultado = { em, ok: true, chave, tamanho: texto.length, linhas };
    await registrar(db, resultado);
    return resultado;
  } catch (e) {
    const resultado = { em, ok: false, erro: String(e?.message || e) };
    await registrar(db, resultado).catch(() => {});
    return resultado;
  }
}

async function guardarLista(db, lista) {
  await db
    .prepare("INSERT INTO meta (chave, valor) VALUES ('backups', ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor")
    .bind(JSON.stringify(lista))
    .run();
}

// Lista das cópias, mais recente primeiro. Vem do banco; sem a lista lá (cópias de antes dela), lê o KV.
export async function listarBackups(env) {
  if (!env.BACKUPS) return [];
  const salva = await env.DB.prepare("SELECT valor FROM meta WHERE chave = 'backups'").first();
  if (salva) {
    try {
      return JSON.parse(salva.valor);
    } catch {
      /* lista corrompida: cai na leitura do KV */
    }
  }
  const chaves = [];
  let cursor;
  do {
    const r = await env.BACKUPS.list({ prefix: PREFIXO, cursor });
    chaves.push(...r.keys);
    cursor = r.list_complete ? undefined : r.cursor;
  } while (cursor);
  return chaves
    .map((k) => ({ chave: k.name, data: k.name.slice(PREFIXO.length), ...(k.metadata || {}) }))
    .sort((a, b) => (a.chave < b.chave ? 1 : -1));
}

export async function lerBackup(env, data) {
  if (!env.BACKUPS || !/^\d{4}-\d{2}-\d{2}$/.test(String(data))) return null;
  return env.BACKUPS.get(PREFIXO + data);
}

export async function ultimoBackup(db) {
  const r = await db.prepare("SELECT valor FROM meta WHERE chave = 'ultimo_backup'").first();
  try {
    return r ? JSON.parse(r.valor) : null;
  } catch {
    return null;
  }
}

// Transforma uma cópia (JSON) em comandos SQL para o banco: apaga o que há em cada tabela e insere as linhas da cópia.
export function backupParaSQL(copia) {
  const valor = (v) => {
    if (v === null || v === undefined) return 'NULL';
    if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'NULL';
    if (typeof v === 'boolean') return v ? '1' : '0';
    return `'${String(v).replaceAll("'", "''")}'`;
  };
  const linhas = [`-- Cópia do Renova.AI de ${copia.criadoEm}`];
  for (const [tabela, registros] of Object.entries(copia.tabelas || {})) {
    const fora = COLUNAS_FORA[tabela];
    if (fora) {
      // Tabela com colunas que não vão na cópia (a foto do personal): em vez de apagar tudo, atualiza quem existe
      // e mantém essas colunas como estão no banco; quem não está na cópia sai.
      const ids = registros.map((r) => valor(r.id)).filter((v) => v !== 'NULL');
      linhas.push(ids.length ? `DELETE FROM "${tabela}" WHERE id NOT IN (${ids.join(', ')});` : `DELETE FROM "${tabela}";`);
      for (const r of registros) {
        const colunas = Object.keys(r).filter((c) => !fora.includes(c));
        const atualizar = colunas.filter((c) => c !== 'id').map((c) => `"${c}" = excluded."${c}"`).join(', ');
        linhas.push(
          `INSERT INTO "${tabela}" (${colunas.map((c) => `"${c}"`).join(', ')}) VALUES (${colunas.map((c) => valor(r[c])).join(', ')})` +
            (atualizar ? ` ON CONFLICT (id) DO UPDATE SET ${atualizar};` : ' ON CONFLICT (id) DO NOTHING;')
        );
      }
      continue;
    }
    linhas.push(`DELETE FROM "${tabela}";`);
    for (const r of registros) {
      const colunas = Object.keys(r);
      linhas.push(`INSERT INTO "${tabela}" (${colunas.map((c) => `"${c}"`).join(', ')}) VALUES (${colunas.map((c) => valor(r[c])).join(', ')});`);
    }
  }
  return linhas.join('\n') + '\n';
}
