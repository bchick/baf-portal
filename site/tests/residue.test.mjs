import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { locateResidue, residueName } from '../src/lib/residue.js';

const read = (f) => JSON.parse(readFileSync(new URL(`../src/lib/models/${f}.json`, import.meta.url)));
const INDEX = read('index');

test('the index lists exactly the residues each model has beads for', () => {
  for (const [id, idx] of Object.entries(INDEX)) {
    const m = read(id);
    assert.equal(idx.chains.length, m.chains.length);
    m.chains.forEach((c, i) => {
      assert.equal(idx.chains[i].symbol, c.symbol);
      if (c.kind !== 'subunit') return;
      const have = new Set(m.res.filter((r, b) => r && m.beads[4 * b + 3] === i));
      const listed = idx.chains[i].resolved.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, k) => a + k));
      assert.deepEqual(listed, [...have].sort((a, b) => a - b), `${id} ${c.symbol}`);
    });
  }
});

test('resolved, missing, placed, paralog and absent residues are told apart', () => {
  const at = (id, s, pos, mates) => locateResidue(INDEX[id], s, { pos }, mates);
  for (const id of ['cBAF', 'PBAF', 'ncBAF']) assert.equal(at(id, 'SMARCA4', 1192).state, 'resolved');
  assert.equal(at('cBAF', 'ARID1A', 1850).state, 'resolved');
  assert.deepEqual(at('cBAF', 'ARID1A', 1050), { state: 'gap', text: 'Residue 1050 is not resolved in PDB 6LTJ.' });
  const placed = INDEX.cBAF.chains.find((c) => c.symbol === 'BCL7A');
  assert.match(at('cBAF', 'BCL7A', placed.resolved[0][0]).text, new RegExp(`PDB ${placed.source_pdb}, the source`));
  const para = at('cBAF', 'SMARCA2', 1162, ['SMARCA4', 'SMARCA2']);
  assert.equal(para.state, 'paralog');
  assert.match(para.text, /models SMARCA4 here, not SMARCA2/);
  assert.equal(at('ncBAF', 'BRD9', 100).state, 'absent');
  assert.equal(locateResidue(INDEX.cBAF, 'SMARCA4', { pos: 1648, cls: 'stop_lost' }), null);
  assert.equal(locateResidue(undefined, 'SMARCA4', { pos: 1 }), null);
});

test('marker names', () => {
  assert.equal(residueName({ p: 'p.Arg1192His', pos: 1192 }), 'Arg1192');
  assert.equal(residueName({ p: null, pos: 7 }), 'residue 7');
});
