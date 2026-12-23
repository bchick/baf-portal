// Variant links. Synthetic cases always run; the exhaustive ones need built
// data (`pixi run build-data`) and skip without it.     npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { studyCode, cancerName } from '../src/lib/glossary.js';
import { classKey } from '../src/lib/colors.js';
import { indexVariants, inflate, linkParts, numberingNote, resolveVariant, withDetails } from '../src/lib/variants.js';

const cv = (vcv, c, s = 1) => ({ vcv, germ: { c, s } });
const GENE = { variants: [
  { k: '1:10-10:A/T', p: 'p.Lys5Ter', mane: 'p.Lys5Ter', pos: 5, cv: cv('VCV1', 'Uncertain significance') },
  { k: '1:12-12:A/T', p: 'p.Lys5Ter', mane: 'p.Lys5Ter', pos: 5, cv: cv('VCV2', 'Pathogenic') },
  { k: '1:90-90:C/T', p: 'p.Gln30Ter', mane: 'p.Gln83Ter', pos: 30, cv: cv('VCV3', 'Pathogenic') },
  { k: '1:250-250:C/T', p: 'p.Gln83Ter', mane: 'p.Gln136Ter', pos: 83, cv: cv('VCV4', 'Benign') },
  { k: 'uniprot:VAR_9', p: null, pos: 40, up: { id: 'VAR_9', desc: 'in CSS4' } },
] };
const TCGA = { variants: [
  { k: '1:12-12:A/T', p: 'p.Lys5Ter', mane: 'p.Lys5Ter', pos: 5, n_pat: 2 },
  { k: '1:13-13:A/G', p: 'p.Lys5Ter', mane: 'p.Lys5Ter', pos: 5, n_pat: 7 },
] };
const ix = indexVariants(GENE, TCGA);

test('a shared label opens the most severe class and lists every allele', () => {
  const r = resolveVariant(ix, 'p.Lys5Ter');
  assert.equal(r.record.id, 'VCV2');
  assert.deepEqual(r.alleles.map((a) => a.id), ['VCV2', 'VCV1', '1:13-13:A/G']);
});

test('TCGA patients stay with their own allele', () => {
  assert.equal(resolveVariant(ix, 'p.Lys5Ter', 'VCV2').record.som.n_pat, 2);
  assert.equal(resolveVariant(ix, 'p.Lys5Ter', 'VCV1').record.som, null);
});

test('UniProt numbering wins, and the MANE reading is offered', () => {
  const r = resolveVariant(ix, 'p.Gln83Ter');
  assert.equal(r.record.pos, 83);
  assert.equal(r.numbering, 'uniprot');
  assert.deepEqual(r.others.map((o) => o.pos), [30]);
});

test('MANE numbering is used only when no UniProt label matches', () => {
  const r = resolveVariant(ix, 'p.Gln136Ter');
  assert.equal(r.record.pos, 83);
  assert.equal(r.numbering, 'mane');
});

test('unlabelled, unknown and stale links', () => {
  assert.equal(resolveVariant(ix, 'VAR_9').record.k, 'uniprot:VAR_9');
  assert.equal(resolveVariant(ix, 'p.Ala1Val'), null);
  const r = resolveVariant(ix, 'p.Lys5Ter', 'VCV999');
  assert.equal(r.record.id, 'VCV2');
  assert.equal(r.idMissing, true);
});

test('numbering note', () => {
  assert.equal(numberingNote([[1, 1, 1115], [1169, 1116, 1204]]), 'after residue 1115');
  assert.equal(numberingNote([[41, 1, 900]]), 'from the first residues on');
  assert.equal(numberingNote([[5, 5, 100]]), 'after residue 104');
});

test('study codes are the TCGA abbreviations', () => {
  assert.equal(studyCode('gbm_tcga_pan_can_atlas_2018'), 'GBM');
  assert.equal(studyCode('lgg_tcga_pan_can_atlas_2018'), 'LGG');
});

// ---- built data ----------------------------------------------------------------
const DATA = new URL('../public/data/', import.meta.url);
const skip = existsSync(new URL('latest.json', DATA)) ? false : 'no built data';
const read = (p) => JSON.parse(readFileSync(new URL(p, DATA)));
const core = (sym, l = read('latest.json')) => inflate(read(`${l.path}${sym}.json`));
const full = (sym, l = read('latest.json')) => {
  const g = core(sym);
  return g.split ? withDetails(g, read(`${l.path}${sym}.details.json`)) : g;
};
const load = (sym, l = read('latest.json')) => indexVariants(core(sym), read(`${l.odbl}${sym}.tcga.json`));

test('every variant has its own link, and the link opens it', { skip }, () => {
  let n = 0;
  for (const sym of Object.keys(read(read('latest.json').path + 'manifest.json').genes)) {
    const g = load(sym), seen = new Set();
    for (const r of g.byKey.values()) {
      const parts = linkParts(g, r), link = parts.map(encodeURIComponent).join('/');
      assert.ok(!seen.has(link), `${sym} ${link} is shared`);
      seen.add(link);
      const back = link.split('/').map(decodeURIComponent);   // as the router reads it
      assert.equal(resolveVariant(g, ...back)?.record.k, r.k, `${sym} ${link}`);
      // links made before allele IDs existed must still open something
      for (const old of [r.p, r.mane]) if (old) assert.ok(resolveVariant(g, old), `${sym} ${old}`);
      n++;
    }
  }
  assert.ok(n > 12000, `only ${n} variants checked`);
});

test('summaries agree with the full records, before and after details load', { skip }, () => {
  const l = read('latest.json');
  for (const sym of Object.keys(read(l.path + 'manifest.json').genes)) {
    const tcga = read(`${l.odbl}${sym}.tcga.json`);
    const a = indexVariants(core(sym), tcga), b = indexVariants(full(sym), tcga);
    assert.equal(a.byKey.size, b.byKey.size);
    for (const [k, r] of b.byKey) {
      const s = a.byKey.get(k);
      assert.equal(s.id, r.id, k);
      assert.deepEqual([s.pos, s.p, s.mane ?? null, s.cls], [r.pos, r.p, r.mane ?? null, r.cls], k);
      if (r.germ) assert.equal(classKey(s.germ), classKey(r.germ), k);
      assert.equal(!!s.germ?.cv && !s.germ.cv.germ, !!r.germ?.cv && !r.germ.cv.germ, k);
    }
    // a shared label must open the same allele whichever file has loaded
    for (const [p, list] of b.byP) assert.deepEqual(a.byP.get(p).map((r) => r.k), list.map((r) => r.k), `${sym} ${p}`);
  }
});

test('every TCGA study has its own code and name', { skip }, () => {
  const l = read('latest.json');
  for (const sym of Object.keys(read(l.path + 'manifest.json').genes)) {
    const st = Object.entries(read(`${l.odbl}${sym}.tcga.json`).per_study);
    assert.equal(new Set(st.map(([id]) => studyCode(id))).size, st.length, sym);
    assert.equal(new Set(st.map(([, s]) => cancerName(s))).size, st.length, sym);
  }
});

test('the numbering cases that used to open the wrong residue', { skip }, () => {
  const g = load('ARID1B');
  for (const p of ['p.Gln1492Ter', 'p.Asp1828Asn']) {
    const r = resolveVariant(g, p);
    assert.equal(r.record.p, p);
    assert.ok(r.others.length, `${p} should offer its MANE reading`);
  }
});

test('P/LP alleles are not hidden behind milder ones', { skip }, () => {
  for (const [sym, p, id] of [['SMARCA2', 'p.Ser1146Arg', 'VCV004281483'], ['SMARCD2', 'p.Tyr406Ter', 'VCV003682590']])
    assert.equal(resolveVariant(load(sym), p).record.id, id);
});
