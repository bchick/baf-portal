// Variant identity and lookup, shared by the route, the panel and the domain map.
//
// A record is one allele (one pipeline key `k`): its ClinVar/UniProt entry
// (`germ`) and/or its TCGA entry (`som`). A protein label can name several
// alleles, and the same label can mean different residues in UniProt and MANE
// numbering, so a label alone does not identify a record.
//
// Links:  .../GENE/p.Arg1192His               the label, when only one allele has it
//         .../GENE/p.Arg1192His/VCV000012345  label plus allele ID, when shared
//         .../GENE/VAR_068209                 the ID alone, when there is no label
import { classKey, CLASS_ORDER } from './colors.js';

// ---- the two gene files --------------------------------------------------------
// <GENE>.json carries a summary of each variant (pipeline/build.py split_gene);
// <GENE>.details.json the rest. inflate() gives a summary the shape of a full
// record, minus evidence; withDetails() completes it. Data built before the split
// has full records in the first file and passes through unchanged.
export function inflate(gene) {
  if (!gene.split) return gene;
  return { ...gene, variants: gene.variants.map((v) => {
    const c = v.c ?? 2, ck = CLASS_ORDER[c] ?? 'Other';
    const r = { k: v.k, pos: v.pos, end: v.end ?? v.pos, cls: v.cls ?? 'missense', p: v.p, mane: 'mane' in v ? v.mane : v.p, ck };
    if (v.v) r.cv = { id: String(v.v), vcv: `VCV${String(v.v).padStart(9, '0')}`, germ: c === 5 ? null : { c: ck, s: v.s ?? 0 } };
    if (v.up) r.up = v.up;
    return r;
  }) };
}
export function withDetails(gene, details) {
  if (!details || !gene.split) return gene;
  return { ...gene, variants: gene.variants.map(({ ck, ...v }) => ({ ...v, ...details.variants[v.k] })) };
}

// Where MANE numbering departs from UniProt's, in words. Blocks are [mane start,
// uniprot start, length] runs that match; the first need not start at residue 1.
export function numberingNote(blocks) {
  const [m, u, n] = blocks?.[0] ?? [];
  if (m == null || m !== u) return 'from the first residues on';
  return `after residue ${u + n - 1}`;
}

const idOf = (germ, k) => germ?.cv?.vcv ?? germ?.up?.id ?? k;

// Most severe ClinVar class first, then review stars, then TCGA patients.
// Alleles seen only in TCGA have no classification and come last.
const rank = (r) => (r.germ ? CLASS_ORDER.indexOf(classKey(r.germ)) : CLASS_ORDER.length);
const bySeverity = (a, b) => rank(a) - rank(b)
  || (b.germ?.cv?.germ?.s ?? 0) - (a.germ?.cv?.germ?.s ?? 0)
  || (b.som?.n_pat ?? 0) - (a.som?.n_pat ?? 0)
  || (a.k < b.k ? -1 : a.k > b.k ? 1 : 0);

export function indexVariants(gene, tcga) {
  const byKey = new Map(), byId = new Map(), byP = new Map(), byMane = new Map(), byPos = new Map();
  for (const v of gene?.variants ?? []) byKey.set(v.k, { ...v, id: idOf(v, v.k), germ: v, som: null });
  for (const v of tcga?.variants ?? []) {
    const r = byKey.get(v.k);
    if (r) r.som = v;
    else byKey.set(v.k, { ...v, id: v.k, germ: null, som: v });
  }
  const add = (m, key, r) => { if (key != null) (m.get(key) ?? m.set(key, []).get(key)).push(r); };
  for (const r of byKey.values()) {
    byId.set(r.id, r);
    add(byP, r.p, r); add(byMane, r.mane, r); add(byPos, r.pos, r);
  }
  for (const m of [byP, byMane, byPos]) for (const list of m.values()) list.sort(bySeverity);
  return { byKey, byId, byP, byMane, byPos };
}

// Route segments (after the gene) that open exactly this record.
export function linkParts(ix, r) {
  if (!r.p) return [r.id];
  return ix.byP.get(r.p).length > 1 ? [r.p, r.id] : [r.p];
}

// Resolve route segments. null when nothing matches; otherwise
//   record     the allele to open
//   alleles    every allele with the same UniProt label (including `record`)
//   numbering  'uniprot' | 'mane' | 'id': how the first segment matched
//   others     alleles for which the label is the MANE name of another residue
//   idMissing  the link named an allele that is not in this data version
export function resolveVariant(ix, label, id = null) {
  if (!ix || !label) return null;
  const uni = ix.byP.get(label) ?? [];
  const mane = (ix.byMane.get(label) ?? []).filter((r) => r.p !== label);
  const hits = uni.length ? uni : mane;
  const named = id ? hits.find((r) => r.id === id) ?? ix.byId.get(id) : null;
  const direct = hits.length ? null : ix.byId.get(label);
  const record = named ?? hits[0] ?? direct;
  if (!record) return null;
  return {
    record,
    alleles: record.p ? ix.byP.get(record.p) : [record],
    numbering: hits.includes(record) ? (uni.length ? 'uniprot' : 'mane') : 'id',
    others: uni.includes(record) ? mane : [],
    idMissing: !!id && !named,
  };
}
