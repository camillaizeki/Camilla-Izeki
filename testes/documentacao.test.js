// Confere se a documentação em docs/ acompanha o código. Se este teste falhar,
// atualize o documento citado na mensagem no mesmo pull request.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, basename } from 'node:path';

const RAIZ = join(import.meta.dirname, '..');
const ler = (c) => readFileSync(join(RAIZ, c), 'utf8');
const DOCS = readdirSync(join(RAIZ, 'docs')).filter((n) => /^(\d\d-.*|README)\.md$/.test(n));
const semDiagrama = (t) => t.replace(/```[\s\S]*?```/g, '');

function arquivos(pasta) {
  return readdirSync(join(RAIZ, pasta)).flatMap((n) => {
    const c = `${pasta}/${n}`;
    return statSync(join(RAIZ, c)).isDirectory() ? arquivos(c) : [c];
  });
}
const CODIGO = ['lib', 'src', 'public', 'testes', 'scripts'].flatMap(arquivos);
const TEXTO = CODIGO.filter((c) => /\.(js|html)$/.test(c) && !c.endsWith('documentacao.test.js')).map(ler).join('\n');

// "RN-01–RN-13", "RN-01 a RN-13" e "RN-07" viram a lista de números.
function citados(texto, sigla) {
  const achados = new Set();
  const re = new RegExp(`${sigla}-(\\d+)(?:\\s*(?:–|a)\\s*${sigla}-(\\d+))?`, 'g');
  for (const [, de, ate] of texto.matchAll(re)) {
    for (let n = +de; n <= +(ate || de); n++) achados.add(n);
  }
  return achados;
}

test('documentação: contagem de testes igual à dos arquivos', () => {
  const doc = ler('docs/12-testes-qualidade.md');
  const lista = readdirSync(join(RAIZ, 'testes')).filter((n) => n.endsWith('.test.js'));
  let total = 0;
  for (const nome of lista) {
    const n = (ler(`testes/${nome}`).match(/^test\(/gm) || []).length;
    total += n;
    assert.ok(doc.includes(`| \`${nome}\` | ${n} |`), `docs/12 §12.3: ${nome} tem ${n} testes`);
  }
  assert.ok(doc.includes(`${lista.length} arquivos, **${total} testes`), `docs/12 §12.1: são ${lista.length} arquivos e ${total} testes`);
  assert.ok(ler('docs/14-diagnostico-recomendacoes.md').includes(`(${total} testes`), `docs/14 §14.1: são ${total} testes`);
});

test('documentação: arquivos e funções citados existem no código', () => {
  const erros = [];
  for (const d of DOCS) {
    const texto = semDiagrama(ler(`docs/${d}`)).replace(/^\| D-\d+ .*$/gm, '');
    for (const [, c] of texto.matchAll(/`((?:lib|src|public|testes|scripts)\/[\w./-]+\.\w+)`/g)) {
      if (!existsSync(join(RAIZ, c))) erros.push(`${d}: arquivo ${c}`);
    }
    for (const [, f] of texto.matchAll(/`([a-zA-Z_]\w*)\(\)`/g)) {
      if (!new RegExp(`\\b${f}\\b`).test(TEXTO)) erros.push(`${d}: função ${f}()`);
    }
  }
  assert.deepEqual(erros, []);
});

test('documentação: rotas da API e versão do banco', () => {
  const versao = Math.max(...[...ler('lib/banco.js').matchAll(/versao:\s*(\d+)/g)].map((m) => +m[1]));
  const doc7 = ler('docs/07-documentacao-tecnica.md');
  assert.ok(doc7.includes(`versão ${versao})`) && doc7.includes(`(2 a ${versao})`), `docs/07 §7.1: banco na versão ${versao}`);
  const doc8 = ler('docs/08-apis-integracoes.md');
  const faltam = new Set();
  for (const [, a, b] of ler('src/api.js').matchAll(/a === '([\w-]+)' && b === '([\w-]+)'/g)) {
    if (!doc8.includes(`${a}/${b}`)) faltam.add(`${a}/${b}`);
  }
  assert.deepEqual([...faltam], [], 'docs/08: rotas sem descrição');
});

test('documentação: requisitos e regras aparecem na matriz', () => {
  const matriz = ler('docs/05-matriz-rastreabilidade.md');
  const faltam = [];
  for (const [sigla, arq] of [['RF', '03-requisitos'], ['RN', '04-regras-negocio']]) {
    const na = citados(matriz, sigla);
    for (const n of citados(ler(`docs/${arq}.md`), sigla)) if (!na.has(n)) faltam.push(`${sigla}-${n}`);
  }
  assert.deepEqual(faltam, []);
});

test('documentação: links entre os documentos funcionam', () => {
  const ancora = (t) => t.trim().toLowerCase().replace(/[`*]/g, '').replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
  const alvos = {};
  for (const d of readdirSync(join(RAIZ, 'docs'))) {
    const t = ler(`docs/${d}`);
    alvos[d] = new Set([...[...semDiagrama(t).matchAll(/^#+ (.+)$/gm)].map((m) => ancora(m[1])), ...[...t.matchAll(/id="([^"]+)"/g)].map((m) => m[1])]);
  }
  const erros = [];
  for (const d of DOCS) {
    for (const [, arq, a] of semDiagrama(ler(`docs/${d}`)).matchAll(/\]\(([\w-]*\.md)?(?:#([^)]+))?\)/g)) {
      const alvo = alvos[basename(arq || d)];
      if (!alvo) erros.push(`${d}: ${arq}`);
      else if (a && !alvo.has(decodeURIComponent(a))) erros.push(`${d}: ${arq || ''}#${a}`);
    }
  }
  assert.deepEqual(erros, []);
});
