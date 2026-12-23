// Plain-language names for the codes the mutation views use.

export const CLINVAR_TIP = {
  'P/LP': 'Pathogenic or likely pathogenic: ClinVar germline classification',
  Conflicting: 'Conflicting classifications: ClinVar submitters disagree about pathogenicity',
  VUS: 'Variant of uncertain significance: not enough evidence to call it pathogenic or benign',
  'B/LB': 'Benign or likely benign: ClinVar germline classification',
  Other: 'Any other ClinVar classification (e.g. risk factor, drug response, not provided), a ClinVar record with no germline classification, or a UniProt variant not annotated as disease-causing',
};

export const SOM_TIP = {
  missense: 'Missense: a single amino acid substitution',
  truncating: 'Truncating: nonsense, frameshift or splice-site changes expected to cut the protein short',
  inframe: 'In-frame: insertions or deletions that keep the reading frame',
  splice: 'Splice: changes at an exon-intron boundary',
  stop_lost: 'Stop lost: the stop codon is removed, extending the protein',
};

// TCGA's own study code: 'gbm_tcga_pan_can_atlas_2018' -> 'GBM'. Unique per study,
// unlike cBioPortal's cancer_type (GBM and LGG share 'difg'; PCPG and SARC 'soft_tissue').
export const studyCode = (id) => id.split('_')[0].toUpperCase();

// "Skin Cutaneous Melanoma (TCGA, PanCancer Atlas)" -> "Skin Cutaneous Melanoma"
export function cancerName(study) {
  return (study?.name ?? '').replace(/\s*\(TCGA, PanCancer Atlas\)\s*$/, '') || (study?.id ? studyCode(study.id) : '');
}
