// One colour per subunit, stable across every complex view: muted, slightly warm
// washes after David Goodsell's watercolours. Paralogs share a hue family and
// differ in lightness so a slot reads as one module.
export const SUBUNIT_COLOR = {
  SMARCA4: '#6ba39e', SMARCA2: '#97c1ba',
  ARID1A: '#dfa066', ARID1B: '#ebc294', ARID2: '#c9974a',
  SMARCC1: '#9a8cc2', SMARCC2: '#b3a6d3',
  SMARCD1: '#7898c6', SMARCD2: '#99b3d6', SMARCD3: '#b7c9e1',
  SMARCE1: '#cf8aaa',
  SMARCB1: '#cd6a63',
  DPF1: '#83a873', DPF2: '#9aba86', DPF3: '#b7cea3',
  SS18: '#d1b35c', SS18L1: '#dfc989',
  ACTL6A: '#8c99a8', ACTL6B: '#a8b2bd', ACTB: '#bbc0c2',
  BCL7A: '#bd94c0', BCL7B: '#cdadcf', BCL7C: '#dcc6dd',
  PBRM1: '#b26d8b', BRD7: '#cd8f9d', PHF10: '#a1b367',
  BICRA: '#a68d60', BICRAL: '#c1ac83', BRD9: '#7bafc2',
};

export function colorOf(sym) { return SUBUNIT_COLOR[sym] || '#8a8f98'; }

// ClinVar germline classes -> palette key (ordered by severity for "worst class" rollups)
export const CLASS_ORDER = ['P/LP', 'Conflicting', 'VUS', 'B/LB', 'Other'];
export const CLASS_COLOR = {
  'P/LP': 'var(--c-plp)', Conflicting: 'var(--c-conf)', VUS: 'var(--c-vus)',
  'B/LB': 'var(--c-blb)', Other: 'var(--c-other)', TCGA: 'var(--c-tcga)', UniProt: 'var(--c-uniprot)',
};

export function classKey(v) {
  if (v?.ck) return v.ck;            // summary record: the pipeline worked the class out
  const c = v?.cv?.germ?.c || '';
  if (/^(Pathogenic|Likely pathogenic|Pathogenic\/Likely pathogenic)/i.test(c)) return 'P/LP';
  if (/conflicting/i.test(c)) return 'Conflicting';
  if (/uncertain/i.test(c)) return 'VUS';
  if (/benign/i.test(c)) return 'B/LB';
  if (!v.cv && v.up) return /pathogenic/i.test(v.up.desc) ? 'P/LP' : 'Other';
  return 'Other';
}
