// Search over complexes, subunits, variants and ClinVar conditions. The variant
// indexes (pipeline/search.py) come in two files because of their licences and are
// joined here. Everything is plain data in, plain data out: no DOM, no fetching.
import { CLASS_ORDER } from './colors.js';

const AA = { ala: 'a', arg: 'r', asn: 'n', asp: 'd', cys: 'c', gln: 'q', glu: 'e', gly: 'g', his: 'h', ile: 'i', leu: 'l',
             lys: 'k', met: 'm', phe: 'f', pro: 'p', ser: 's', thr: 't', trp: 'w', tyr: 'y', val: 'v', ter: '*', sec: 'u' };
const short = (p) => p.replace(/[A-Z][a-z]{2}/g, (m) => AA[m.toLowerCase()] ?? m).toLowerCase();
const tight = (s) => s.toLowerCase().replace(/[-_/.\s]/g, '');            // INI-1 = INI1
const words = (s) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const vcv = (n) => `VCV${String(n).padStart(9, '0')}`;

const forms = (p) => (p ? [p.toLowerCase(), short(p)] : []);

export function buildSearch(comp, base, tcga) {
  const complexes = Object.entries(comp.complexes).map(([id, c]) => ({ id, name: c.name, keys: [id, ...(c.synonyms ?? [])].map(tight), words: words(c.name) }));
  const genes = Object.values(comp.subunits).map((s) => ({
    sym: s.symbol, name: s.name, common: s.common_name,
    names: [...new Set([s.symbol, ...(s.common_name?.split('/') ?? []), ...(s.aliases ?? []), ...(s.previous_symbols ?? [])])],
  })).map((g) => ({ ...g, keys: g.names.map(tight), words: words(g.name) }));
  const variants = [], byKey = new Map(), shared = new Map();
  const add = (gene, [p, id, x, mane], from) => {
    const key = `${gene} ${id}`;
    let v = byKey.get(key);
    if (!v) {
      v = { gene, p: p && `p.${p}`, id: typeof id === 'number' ? vcv(id) : id, num: typeof id === 'number' ? id : null,
            c: null, n: 0, pos: p ? +p.match(/\d+/)?.[0] : null, forms: forms(p), mane: mane && `p.${mane}`, maneForms: forms(mane) };
      byKey.set(key, v); variants.push(v);
      if (p) shared.set(`${gene} ${p}`, (shared.get(`${gene} ${p}`) ?? 0) + 1);
    }
    if (from === 'tcga') v.n = x; else v.c = x;
  };
  for (const [g, rows] of Object.entries(base?.variants ?? {})) for (const r of rows) add(g, r, 'base');
  for (const [g, rows] of Object.entries(tcga?.variants ?? {})) for (const r of rows) add(g, r, 'tcga');
  for (const v of variants) v.shared = !!v.p && shared.get(`${v.gene} ${v.p.slice(2)}`) > 1;
  const conditions = Object.entries(base?.conditions ?? {}).map(([name, g]) => ({
    name, words: words(name), genes: Object.entries(g).map(([sym, n]) => ({ sym, n })), total: Object.values(g).reduce((a, b) => a + b, 0),
  }));
  return { complexes, genes, variants, conditions };
}

// Route segments after the gene, as linkParts() in variants.js builds them.
export const variantParts = (v) => (!v.p ? [v.id] : v.shared ? [v.p, v.id] : [v.p]);
export const classLabel = (v) => (v.c == null ? null : v.id.startsWith('VAR_') ? 'UniProt' : CLASS_ORDER[v.c] ?? 'No germline class');

const prefixAll = (qs, ws) => qs.every((q) => ws.some((w) => w.startsWith(q)));

function variantScore(v, q, fs) {
  const hit = (list) => {
    if (list.includes(q)) return 0;
    if (/^\d+$/.test(q)) return v.pos === +q ? 2 : Infinity;
    if (fs && list[1]?.startsWith(fs) && list[1].includes('fs')) return 1;
    if (q.length < 2 || !/\d/.test(q)) return Infinity;
    const f = list.find((x) => x.startsWith(q));
    // "R119" is residue 119 first, then 1190 to 1199
    return !f ? Infinity : /\d$/.test(q) && /\d/.test(f[q.length]) ? 3 : 1;
  };
  return Math.min(hit(v.forms), hit(v.maneForms) + 0.5);
}

const LIMIT = { genes: 8, variants: 8, conditions: 4 };

export function search(ix, query) {
  const out = { complexes: [], genes: [], variants: [], conditions: [], more: { genes: 0, variants: 0, conditions: 0 } };
  const raw = query.trim();
  if (!raw) return out;
  const parts = raw.split(/[\s,]+|:(?=p\.)|:(?=[A-Za-z]+\d)/).filter(Boolean);
  // A subunit named anywhere in the query limits the variants and conditions to it.
  const named = parts.map((t) => ix.genes.filter((g) => g.keys.includes(tight(t))));
  const scope = parts.length > 1 && named.some((g) => g.length) ? new Set(named.flat().map((g) => g.sym)) : null;
  const rest = scope ? parts.filter((_, i) => !named[i].length) : parts;
  const inScope = (sym) => !scope || scope.has(sym);

  const whole = tight(raw), qw = words(raw);
  const gene = [];
  for (const g of ix.genes) {
    const s = scope ? (scope.has(g.sym) ? 1 : Infinity)
      : g.keys[0] === whole ? 0 : g.keys.includes(whole) ? 1 : g.keys[0].startsWith(whole) ? 2
      : g.keys.some((k) => k.startsWith(whole)) ? 3 : qw.length && qw.join('').length > 2 && prefixAll(qw, g.words) ? 4 : Infinity;
    // which alias matched, when the symbol itself did not
    if (s < Infinity) gene.push({ ...g, s, via: g.keys[0].startsWith(whole) ? null : g.names[g.keys.findIndex((k) => k.startsWith(whole))] ?? null });
  }
  gene.sort((a, b) => a.s - b.s || (a.sym < b.sym ? -1 : 1));
  if (!scope) out.complexes = ix.complexes.filter((c) => c.keys.some((k) => k.startsWith(whole)) || (qw.join('').length > 2 && prefixAll(qw, c.words)));

  if (rest.length) {
    const vq = rest.join('').toLowerCase().replace(/^p\./, '').replace(/[()]/g, '').replace(/^([a-z]\d+)x$/, '$1*');
    const fs = vq.match(/^(?:([a-z]{3})|([a-z]))(\d+)fs/), lead = fs && (fs[2] ?? AA[fs[1]]) + fs[3];
    const id = vq.match(/^(?:vcv0*)?(\d+)(?:\.\d+)?$/)?.[1];
    const hits = [];
    for (const v of ix.variants) {
      if (!inScope(v.gene)) continue;
      const s = (id && v.num === +id) || v.id.toLowerCase() === vq ? 0 : variantScore(v, vq, lead);
      if (s < Infinity) hits.push({ ...v, s });
    }
    const sev = (v) => v.c ?? CLASS_ORDER.length + 1;
    hits.sort((a, b) => a.s - b.s || sev(a) - sev(b) || b.n - a.n || a.pos - b.pos || (a.id < b.id ? -1 : 1));
    out.variants = hits.slice(0, LIMIT.variants); out.more.variants = hits.length - out.variants.length;

    const cw = words(rest.join(' '));
    if (cw.join('').length > 2) {
      const cs = ix.conditions.filter((c) => prefixAll(cw, c.words))
        .map((c) => ({ ...c, genes: c.genes.filter((g) => inScope(g.sym)) })).filter((c) => c.genes.length)
        .sort((a, b) => (b.words[0].startsWith(cw[0]) - a.words[0].startsWith(cw[0])) || b.genes.length - a.genes.length || b.total - a.total || a.name.length - b.name.length);
      out.conditions = cs.slice(0, LIMIT.conditions); out.more.conditions = cs.length - out.conditions.length;
    }
  }
  out.genes = gene.slice(0, LIMIT.genes); out.more.genes = gene.length - out.genes.length;
  return out;
}
