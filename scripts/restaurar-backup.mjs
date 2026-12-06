// Converte uma cópia de segurança baixada na administração (JSON) em um arquivo SQL para restaurar o banco.
// Uso:   node scripts/restaurar-backup.mjs renova-ai-backup-2026-12-13.json
// Depois: npx wrangler d1 execute NOME_DO_BANCO --remote --file=renova-ai-backup-2026-12-13.sql
//         (o nome do banco aparece em "npx wrangler d1 list")
// Atenção: a restauração apaga os dados atuais de cada tabela e põe os da cópia no lugar.
import { readFile, writeFile } from 'node:fs/promises';
import { backupParaSQL } from '../lib/backup.js';

const entrada = process.argv[2];
if (!entrada) {
  console.error('Informe o arquivo da cópia: node scripts/restaurar-backup.mjs renova-ai-backup-AAAA-MM-DD.json');
  process.exit(1);
}
const copia = JSON.parse(await readFile(entrada, 'utf8'));
if (copia.app !== 'renova-ai' || !copia.tabelas) {
  console.error('Este arquivo não parece uma cópia do Renova.AI.');
  process.exit(1);
}
const saida = entrada.replace(/\.json$/i, '') + '.sql';
await writeFile(saida, backupParaSQL(copia));
const total = Object.values(copia.tabelas).reduce((t, r) => t + r.length, 0);
console.log(`Pronto: ${saida} (${Object.keys(copia.tabelas).length} tabelas, ${total} linhas, cópia de ${copia.criadoEm}).`);
console.log(`Para restaurar: npx wrangler d1 execute NOME_DO_BANCO --remote --file=${saida}`);
