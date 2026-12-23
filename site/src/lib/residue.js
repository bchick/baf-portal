// Where a variant's residue is in a complex's structure. Works from the small
// model index (models/index.json, written by pipeline/bead_model.py), whose
// `resolved` ranges list each chain's modelled UniProt residues, so the answer
// needs no 3D model. Residue numbers are only ever looked up on the protein's own
// chain: a paralog modelled in its place is numbered differently.
const covers = (ranges, pos) => !!ranges?.some(([a, b]) => pos >= a && pos <= b);

// -> null when there is nothing to say, else { state, text }
//   state  'resolved' | 'gap' (own chain, residue missing) | 'paralog' | 'absent'
export function locateResidue(idx, symbol, record, mates = [symbol]) {
  const pos = record?.pos;
  if (!idx || !pos || record.cls === 'stop_lost') return null;      // the stop codon is no residue
  const subunits = idx.chains.filter((c) => c.kind === 'subunit');
  const own = subunits.filter((c) => c.symbol === symbol);
  if (own.length) {
    const hit = own.find((c) => covers(c.resolved, pos));
    const src = (hit ?? own[0]).source_pdb;
    const where = src ? `PDB ${src}, the source of the ${symbol} placed in this model` : `PDB ${idx.pdb}`;
    return hit ? { state: 'resolved', text: `Residue ${pos} is resolved in ${where}.` }
      : { state: 'gap', text: `Residue ${pos} is not resolved in ${where}.` };
  }
  const other = subunits.find((c) => mates.includes(c.symbol));
  if (other) return { state: 'paralog',
    text: `PDB ${other.source_pdb ?? idx.pdb} models ${other.symbol} here, not ${symbol}. Their residue numbers differ, so residue ${pos} is not marked.` };
  return { state: 'absent', text: `${symbol} is not resolved in PDB ${idx.pdb}.` };
}

// "Arg1192" for the marker; the bare number when the label starts elsewhere.
export function residueName(record) {
  const m = record?.p?.match(/^p\.([A-Z][a-z]{2})(\d+)/);
  return m && +m[2] === record.pos ? m[1] + m[2] : `residue ${record?.pos}`;
}
