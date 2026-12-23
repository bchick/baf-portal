import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { buildSearch, search, variantParts } from '../src/lib/search.js';

const sub = (symbol, aliases = [], common_name = null, name = 'x', previous_symbols = []) => ({ symbol, aliases, common_name, name, previous_symbols });
const comp = {
  complexes: { cBAF: { name: 'canonical BAF', synonyms: ['BAF'] }, ncBAF: { name: 'non-canonical BAF', synonyms: ['GBAF'] } },
  subunits: {
    SMARCA4: sub('SMARCA4', ['BRG1', 'BAF190', 'SNF2'], 'BRG1'), SMARCA2: sub('SMARCA2', ['BRM', 'BAF190', 'SNF2'], 'BRM'),
    SMARCB1: sub('SMARCB1', ['INI-1', 'SNF5'], 'BAF47/INI1/SNF5'), BICRA: sub('BICRA', [], 'GLTSCR1', 'BRD4 interacting protein', ['GLTSCR1']),
  },
};
const base = {
  variants: { SMARCA4: [['Arg1192His', 10, 2], ['Arg1192Cys', 11, 0], ['Arg1192Cys', 12, 2], ['Arg119Gly', 13, 2], ['Lys5ProfsTer9', 14, 0]],
              SMARCB1: [['Arg37His', 20, 0, 'Arg46His'], [null, 'VAR_7', 4], ['Arg1192His', 21, 3], ['Gln40Ter', 22, 0]] },
  conditions: { 'Coffin-Siris syndrome': { SMARCB1: 1, SMARCA4: 9 }, 'Rhabdoid tumor': { SMARCB1: 4 }, 'Autism in Coffin-Siris': { SMARCA4: 50 } },
};
const tcga = { variants: { SMARCA4: [['Arg1192His', 10, 7], ['Gly1232Ser', '19:1-1:G/A', 3]] } };
const ix = buildSearch(comp, base, tcga);
const syms = (q) => search(ix, q).genes.map((g) => g.sym);
const vars = (q) => search(ix, q).variants.map((v) => `${v.gene} ${v.p ?? v.id}`);

test('subunits by symbol, alias, previous symbol and name', () => {
  assert.equal(syms('BRG1')[0], 'SMARCA4');
  assert.equal(syms('ini1')[0], 'SMARCB1');
  assert.equal(syms('INI-1')[0], 'SMARCB1');
  assert.equal(syms('GLTSCR1')[0], 'BICRA');
  assert.deepEqual(syms('BAF190'), ['SMARCA2', 'SMARCA4']);        // a shared alias returns both
  assert.deepEqual(syms('snf2').slice(0, 2), ['SMARCA2', 'SMARCA4']);
  assert.deepEqual(syms('brd4 inter'), ['BICRA']);
  assert.deepEqual(search(ix, 'gbaf').complexes.map((c) => c.id), ['ncBAF']);
});

test('variants in every notation', () => {
  for (const q of ['R1192H', 'r1192h', 'p.R1192H', 'p.Arg1192His', 'Arg1192His', 'p.(Arg1192His)'])
    assert.deepEqual(vars(q), ['SMARCA4 p.Arg1192His', 'SMARCB1 p.Arg1192His'], q);
  for (const q of ['SMARCA4 R1192H', 'R1192H BRG1', 'SMARCA4:p.Arg1192His', 'brg1:R1192H']) assert.deepEqual(vars(q), ['SMARCA4 p.Arg1192His'], q);
  assert.deepEqual(vars('Q40*'), ['SMARCB1 p.Gln40Ter']);
  assert.deepEqual(vars('Q40X'), ['SMARCB1 p.Gln40Ter']);
  assert.deepEqual(vars('K5fs'), ['SMARCA4 p.Lys5ProfsTer9']);
  assert.deepEqual(vars('Lys5fs'), ['SMARCA4 p.Lys5ProfsTer9']);
  assert.deepEqual(vars('R46H'), ['SMARCB1 p.Arg37His']);           // MANE numbering
  assert.deepEqual(vars('VCV000000020'), ['SMARCB1 p.Arg37His']);
  assert.deepEqual(vars('VCV000000020.3'), ['SMARCB1 p.Arg37His']);
  assert.deepEqual(vars('var_7'), ['SMARCB1 VAR_7']);
  assert.deepEqual(vars('G1232S'), ['SMARCA4 p.Gly1232Ser']);       // TCGA only
  assert.equal(vars('R119')[0], 'SMARCA4 p.Arg119Gly');             // residue 119 before 1192
  assert.equal(vars('1192').length, 4);
  assert.equal(vars('SMARCA4').length, 0);
});

test('one allele is one result, and links are unique', () => {
  const [v] = search(ix, 'SMARCA4 R1192H').variants;
  assert.deepEqual([v.c, v.n, variantParts(v)], [2, 7, ['p.Arg1192His']]);
  assert.deepEqual(search(ix, 'R1192C').variants.map(variantParts), [['p.Arg1192Cys', 'VCV000000011'], ['p.Arg1192Cys', 'VCV000000012']]);
});

test('conditions list the genes with P/LP variants', () => {
  const c = search(ix, 'Coffin-Siris').conditions;
  assert.equal(c[0].name, 'Coffin-Siris syndrome');
  assert.deepEqual(search(ix, 'coffin siris SMARCB1').conditions.map((x) => x.genes.map((g) => g.sym)), [['SMARCB1']]);
  assert.equal(search(ix, 'co').conditions.length, 0);
});

test('works before the indexes load, and with odd input', () => {
  assert.equal(search(buildSearch(comp, null, null), 'BRG1').genes[0].sym, 'SMARCA4');
  for (const q of ['', '   ', '*', '(', '[a', '-', ':', 'p.', '\\', '9'.repeat(400)]) assert.ok(search(ix, q));
});

// The answers a visitor would expect, on whatever data was last built.
const DATA = new URL('../public/data/', import.meta.url);
const latest = existsSync(new URL('latest.json', DATA)) && JSON.parse(readFileSync(new URL('latest.json', DATA)));
const has = latest && existsSync(new URL(latest.path + 'search.json', DATA));
test('built indexes answer the usual questions', { skip: !has && 'data built before the search index' }, () => {
  const read = (f) => JSON.parse(readFileSync(new URL(f, DATA)));
  const real = buildSearch(read(latest.path + 'complexes.json'), read(latest.path + 'search.json'), read(latest.odbl + 'search.tcga.json'));
  const top = (q) => search(real, q);
  assert.equal(top('BRG1').genes[0].sym, 'SMARCA4');
  assert.equal(top('INI1').genes[0].sym, 'SMARCB1');
  assert.equal(top('GLTSCR1').genes[0].sym, 'BICRA');
  assert.ok(top('R1192H').variants.some((v) => v.gene === 'SMARCA4' && v.p === 'p.Arg1192His' && v.n > 0));
  assert.equal(top("Coffin-Siris").conditions[0].name, "Coffin-Siris syndrome");   // before its numbered subtypes
  const t = performance.now(); for (const q of ['R', 'R1', 'R11', 'coffin', 'SMARCA4 R1192H']) search(real, q);
  assert.ok((performance.now() - t) / 5 < 60, 'a keystroke should take well under a frame or two');
});
