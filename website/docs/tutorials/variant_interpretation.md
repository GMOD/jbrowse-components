---
title: Does a new stop codon matter? (BRCA2)
sidebar_label: Variant interpretation (BRCA2)
description:
  Compare two stop codons near the end of BRCA2, one pathogenic and one benign,
  against the transcript, ClinVar, gnomAD and a carrier's reads
guide_category: Tutorials
tutorial_category: Reviewing variant calls
---

An annotated VCF marks every new stop codon as high impact, but one near the end
of a protein may do no harm. Two stop codons stand 52 bases apart near the end
of _BRCA2_. One causes a hereditary risk of breast and ovarian cancer, and about
one European in fifty-five has the other. We compare the public evidence on
each, as an example and not as clinical advice.

<Figure caption="BRCA2's last coding exon, with ClinVar's stop-gained variants colored by classification and gnomAD's truncating variants plotted by allele frequency. The two shaded columns are the two stop codons." src="/img/variant_interpretation/last_exon.png" />

## Prerequisites

- a JBrowse to open the hosted hg38 config in ([Web](/docs/quickstart_web) or
  [Desktop](/docs/quickstart_desktop))
- bcftools, for listing the stop-gained variants of your own VCF

<!-- BEGIN GENERATED TUTORIAL_INSTALL bcftools -->

```bash
# Debian/Ubuntu
sudo apt install bcftools
# or conda, which has every tool above
conda install -c bioconda -c conda-forge bcftools
```

<!-- END GENERATED TUTORIAL_INSTALL bcftools -->

## The data

The genes, UniProt regions, ClinVar and gnomAD are tracks of the
[genomes.jbrowse.org hg38 page](https://genomes.jbrowse.org/ucsc/hg38/). For a
gene or VCF of your own, see [On your own files](#on-your-own-files).

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                                                  | File                                                                                           |
| ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| ClinVar's variants under 50 bp, which UCSC updates                                          | [clinvarMain.bb](https://genome-browser.s3.amazonaws.com/gbdb/hg38/bbi/clinvar/clinvarMain.bb) |
| gnomAD v4.1.1 exome variants                                                                | [exomes.bb](https://genome-browser.s3.amazonaws.com/gbdb/hg38/gnomAD/v4.1.1/exomes/exomes.bb)  |
| Reads around _BRCA2_, cut from the 30x Illumina CRAM of HG00108, a 1000 Genomes participant | [HG00108.chr13_BRCA2.cram](https://jbrowse.org/demos/1000g_slices/HG00108.chr13_BRCA2.cram)    |

</details>

## Open the two variants on BRCA2's transcript

The two variants are:

- p.Tyr3308Ter, chr13:32,398,437, C>G or C>A
- p.Lys3326Ter, chr13:32,398,489, A>T

1. Open hg38 from [genomes.jbrowse.org](https://genomes.jbrowse.org/ucsc/hg38/)
   and enter `chr13:32,398,428-32,398,498` in the location box.
2. In the track selector, turn off **NCBI RefSeq - RefSeq All** and turn on
   **NCBI RefSeq - RefSeq Curated** and **ClinVar Variants - ClinVar SNVs**.
3. In the RefSeq Curated track's menu, choose **Gene glyph → Representative
   transcript**. _BRCA2_'s transcripts number the codons differently, and the
   variants' names are based on this one.
4. ClinVar has an entry at nearly every base here. To keep the stop codons,
   choose **Filter by → Edit filters...** in the ClinVar track's menu and type:

```text
feature.molConseq == 'nonsense'
```

<Figure caption="The two stop codons at base level: the RefSeq exon with its amino acids, ClinVar's stop-gained variants, and the gnomAD plot made below." src="/img/variant_interpretation/two_stops.png" />

ClinVar calls the variant at Tyr3308 pathogenic and the one at Lys3326 benign,
both after review by an expert panel. Click a block for its accession, review
status and ClinVar link.

## Check what each stop codon removes from the protein

A stop codon usually destroys the mRNA through nonsense-mediated decay, so that
copy makes no protein. A stop in a gene's last exon is predicted to escape the
decay and leave a shortened protein. Zoom out to the last coding exon,
`chr13:32,398,090-32,398,790`, and turn on two more tracks:

- **NMD Escape - MANE** covers the whole exon, so both variants are predicted to
  leave a shortened protein: 3,307 or 3,325 of BRCA2's 3,418 amino acids
- **UniProt - Interest** marks TR2, a region that binds RAD51, the enzyme BRCA2
  brings to broken DNA. Both stop codons are inside it

Neither track separates the two variants. Nor does LOFTEE, gnomAD's
loss-of-function predictor, which marks both low-confidence because they
truncate only the end of the protein.

## Compare how often gnomAD sees each variant

A variant far more common than a gene's known disease-causing variants is
unlikely to be another of them. This track plots gnomAD's variants by allele
frequency, keeping those predicted to truncate a protein:

```json addtrack genome=hg38 loc=chr13:32,398,090-32,398,790
{
  "type": "FeatureTrack",
  "trackId": "gnomad_exomes_plof_af",
  "name": "gnomAD v4.1.1 exomes, truncating variants by allele frequency",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "BigBedAdapter",
    "uri": "https://genome-browser.s3.amazonaws.com/gbdb/hg38/gnomAD/v4.1.1/exomes/exomes.bb"
  },
  "displays": [
    {
      "type": "LinearMarkDisplay",
      "filter": ["jexl:feature.annot == 'pLoF'", "jexl:feature.AC > 0"],
      "encoding": {
        "y": {
          "scale": { "type": "log", "domainMin": 1e-7, "domainMax": 0.1 },
          "axis": { "title": "Allele frequency" }
        }
      },
      "marks": [
        {
          "mark": "point",
          "encoding": {
            "y": "jexl:feature.AF * 1",
            "size": 8,
            "color": { "value": "#333333" }
          }
        }
      ]
    }
  ]
}
```

p.Lys3326Ter is the highest point in the exon. The counts, read from gnomAD and
ClinVar on 2026-12-22:

|                                    | p.Tyr3308Ter (C>G) | p.Lys3326Ter        |
| ---------------------------------- | ------------------ | ------------------- |
| Alleles in gnomAD v4.1 exomes      | 3 of 1,461,868     | 11,863 of 1,461,794 |
| People with two copies             | 0                  | 69                  |
| Frequency in non-Finnish Europeans | 0.0003%            | 0.9%                |
| ClinVar's expert-panel review      | Pathogenic (2016)  | Benign (2024)       |

The frequency alone is enough for the panel to call p.Lys3326Ter benign:

- The panel uses gnomAD's filter allele frequency, a cautious estimate that
  allows for small samples, and leaves out populations that grew from a few
  founders.
- A variant above 0.1% is benign, unless it is a known pathogenic founder
  variant.
- p.Lys3326Ter is at 0.8%, in the older gnomAD releases the panel uses.

## Find the evidence behind the rare variant

Being rare does not make a variant harmful. One base to the right of
p.Tyr3308Ter, ClinVar has p.Glu3309Ter, which is as rare in gnomAD and which the
same panel classes as uncertain.

To see where the change falls, open the whole exon again and give each
classification a row, from the ClinVar track's menu:

1. Choose **Display types → Multi-row display**.
2. Choose **One row per → Attribute...** and write `clinSign` in place of
   `type`.
3. The new display starts without the filter, so enter it again under **Filter
   by...**.

The figure at the top of the page shows these rows, sorted by severity. The stop
codons up to Tyr3308 are all pathogenic or likely pathogenic, and from Glu3309
on none are.

<Tour name="variant_interpretation/rows_by_classification" caption="Split ClinVar's stop codons into a row per classification, with each menu pointed out in JBrowse." />

The reasons are in the reviewers' comments on each variant's ClinVar page:

- **[p.Tyr3308Ter](https://www.ncbi.nlm.nih.gov/clinvar/variation/52916/)** is
  found in families with breast and ovarian cancer. Mouse stem cells that depend
  on the shortened protein repair DNA poorly
  ([Kuznetsov et al. 2008](https://doi.org/10.1038/nm.1719))
- **[p.Glu3309Ter](https://www.ncbi.nlm.nih.gov/clinvar/variation/52919/)** gave
  opposite results in two such cell assays, and has too little family data to
  settle it
- **[p.Lys3326Ter](https://www.ncbi.nlm.nih.gov/clinvar/variation/38266/)**
  repairs DNA as well as the full protein in the cell assay
  ([Mesman et al. 2019](https://doi.org/10.1038/s41436-018-0052-2)), and does
  not follow cancer through families

p.Lys3326Ter keeps the protein through Glu3309, which the panel treats as the
end of the part known to be needed. p.Tyr3308Ter stops just short of it.

"Benign" means that p.Lys3326Ter does not bring the high risk of a disabled
_BRCA2_ copy. It does not mean no effect:

- cells with it were more sensitive to cisplatin, a drug that damages DNA: 44%
  of the usual dose had the same effect (Mesman et al. 2019)
- a study of over 150,000 people found the odds of having it 1.28 times as high
  with breast cancer and 1.26 times with ovarian cancer
  ([Meeks et al. 2016](https://doi.org/10.1093/jnci/djv315))

## Check the call in a carrier's reads

Before weighing a variant in your own sample, check that the reads support it.
The 1000 Genomes participant HG00108 has one copy of p.Lys3326Ter:

```json addtrack genome=hg38 loc=chr13:32,398,428-32,398,498
{
  "type": "AlignmentsTrack",
  "trackId": "hg00108_reads",
  "name": "HG00108, 30x Illumina (1000 Genomes)",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "CramAdapter",
    "uri": "https://jbrowse.org/demos/1000g_slices/HG00108.chr13_BRCA2.cram"
  }
}
```

Open `chr13:32,398,428-32,398,498` again, and choose **Color by → Strand** in
the track menu:

<Figure caption="HG00108's reads over the two stop codons, colored by strand. The red T under Lys3326 is the variant." src="/img/variant_interpretation/carrier_reads.png" />

A real heterozygous variant is:

- in about half the reads, from both strands
- away from the reads' ends
- without other mismatches beside it

Where reads could have come from another locus, the pileup cannot settle the
call, which [](/docs/tutorials/mappability_qc) covers.

## On your own files

Any annotated VCF aligned to hg38 loads beside the hosted tracks: choose **File
→ Open track...** and give it the VCF, then again for the reads.

If a report or paper gives only a protein change, Ensembl's
[Variant Recoder](https://rest.ensembl.org/documentation/info/variant_recoder)
turns it into genomic positions
([p.Lys3326Ter as an example](https://rest.ensembl.org/variant_recoder/human/BRCA2:p.Lys3326Ter?content-type=application/json)).
Several DNA changes can give the same protein change, so check the answer
against the codon number the gene track draws.

This command writes the stop-gained records of a VCF annotated by VEP. For
SnpEff, write `ANN` in place of `CSQ`:

```bash
# ~ matches a substring, so a record with the term on any transcript is kept
bcftools view -i 'INFO/CSQ~"stop_gained"' -Oz -o stops.vcf.gz calls.vcf.gz
bcftools index -t stops.vcf.gz
```

For each record, ask in order:

- Does the stop codon escape decay, and what does the shortened protein lose?
- Is the variant too common in gnomAD for the disease in question?
- What do ClinVar's reviewers cite, for this variant and for the stop codons on
  either side?
- Do the reads support the call?

Most species have no ClinVar or gnomAD. The first and last questions need only a
gene track and the reads, and a cohort's genotypes take gnomAD's place: a stop
codon that many healthy animals have in two copies is unlikely to cause a severe
disease. [](/docs/tutorials/protein_variants_dog_myelopathy) opens a disease
variant under the genotypes of about two thousand dogs.

## See also

- [](/docs/tutorials/mappability_qc)
- [](/docs/tutorials/analyze_trio)
- [](/docs/tutorials/protein_variants_dog_myelopathy)
- [](/docs/tutorials/genomes_proteins)
- [](/docs/tutorials/genomes_basics)
- [](/docs/config_guides/mark_display)

## Citations

- Kuznetsov et al. (2008).
  [Mouse embryonic stem cell-based functional assay to evaluate mutations in BRCA2](https://doi.org/10.1038/nm.1719)
- Meeks et al. (2016).
  [BRCA2 Polymorphic Stop Codon K3326X and the Risk of Breast, Prostate, and Ovarian Cancers](https://doi.org/10.1093/jnci/djv315)
- Mesman et al. (2019).
  [The functional impact of variants of uncertain significance in BRCA2](https://doi.org/10.1038/s41436-018-0052-2),
  the cell assay the panel cites for p.Lys3326Ter
