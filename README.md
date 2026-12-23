# BAF-portal

Human BAF (mSWI/SNF) chromatin remodeling complexes in one place: which subunits make up cBAF, PBAF and
ncBAF, where they sit in the cryo-EM structures, and which variants are found in cancer and in the germline,
each with the papers behind it.

**https://www.brentchick.com/baf-portal/**

![cBAF, PBAF and ncBAF side by side](docs/screenshots/compare.png)

- **Complexes:** composition curated from the literature, with every membership claim cited and disagreements shown.
- **Structures:** 3D models and flat drawings of PDB 6LTJ, 7VDV and 9WBZ on a common scale. Subunits borrowed from
  another structure are marked, and unresolved ones are listed rather than drawn.
- **Variants:** ClinVar and UniProt variants and TCGA mutations on each subunit's domain map, in UniProt numbering.
  Where MANE Select numbering differs, as in ARID1B, both are given.
- **Evidence:** citations graded as curated, cited by a ClinVar submitter, or text-mined.
- **Links:** every subunit and variant has its own address, for example
  [`#/cBAF/SMARCA4/p.Arg1192His`](https://www.brentchick.com/baf-portal/#/cBAF/SMARCA4/p.Arg1192His).

![SMARCA4 R1192H on the domain map and in the cBAF structure](docs/screenshots/variant.png)

BAF-portal is for research, not for clinical decisions.

## Data

The data are rebuilt from their sources on a weekly schedule. A build stops if any variant's reference residue
disagrees with the UniProt sequence.

| Source | Used for | Terms |
|---|---|---|
| [UniProt](https://www.uniprot.org) | sequences, domains, natural variants | CC BY 4.0 |
| [InterPro / Pfam](https://www.ebi.ac.uk/interpro/) | further domains | CC0 |
| [ClinVar](https://www.ncbi.nlm.nih.gov/clinvar/) | germline variants and their submitters | public domain |
| [cBioPortal](https://www.cbioportal.org), TCGA PanCancer Atlas | somatic mutations | ODbL 1.0 |
| [Ensembl VEP](https://www.ensembl.org/vep) | consequences, MANE numbering | open |
| [CIViC](https://civicdb.org) | clinical evidence | CC0 |
| [LitVar2](https://www.ncbi.nlm.nih.gov/research/litvar2/), PubMed | papers per variant | public domain |
| [RCSB PDB](https://www.rcsb.org) | structures | CC0 |

Found a mistake? Use "Suggest edit" on the site, or open an issue.

## Running it locally

The pipeline needs [pixi](https://pixi.sh), and the site needs Node 22.

```sh
pixi run build-data        # fetch, map and check; writes site/public/data/ (slow the first time)
pixi run test
cd site
npm ci
npm run dev
npm test
```

`BAF_GENES=SMARCA4,ARID1A pixi run build-data` builds just those genes. Curated composition is in
`data/curated/composition.yaml`; `pixi run verify` checks its papers and identifiers against the live databases.

## Licences

- Code: MIT ([LICENSE](LICENSE)).
- Cartoon drawings and exported figures: CC BY 4.0 ([licence](site/src/lib/cartoons/LICENSE.md)).
- Data files under `odbl/` on the site, which hold everything derived from TCGA: ODbL 1.0, share-alike.
- Other data keep the terms of their source, listed above and in each version's `manifest.json`.

To cite the portal, see [About](https://www.brentchick.com/baf-portal/#/about) and include the data version.
