---
name: ccr5-delta32-allele-tutorial-draft
description: Draft CCR5 Δ32 tutorial whose reader builds the deletion allele from a 1000 Genomes sample and opens it as a synteny track under hg38, verified end to end; it waits on whether the site wants the page.
---

# CCR5 Δ32 allele tutorial (draft, not on the site)

The reader cuts a Δ32 haplotype out of a phased 1000 Genomes VCF and opens it as
an assembly under hg38 in a linear synteny view. Every step ran on 2026-10-22.

```bash
URL=https://ftp.1000genomes.ebi.ac.uk/vol1/ftp/data_collections/1000G_2504_high_coverage/working/20220422_3202_phased_SNV_INDEL_SV/1kGP_high_coverage_Illumina.chr3.filtered.SNV_INDEL_SV_phased_panel.vcf.gz
bcftools view -r chr3:46368001-46379000 -Oz -o slice.vcf.gz "$URL"
tabix -p vcf slice.vcf.gz
curl "https://api.genome.ucsc.edu/getData/sequence?genome=hg38;chrom=chr3;start=46368000;end=46379000" |
  python3 -c "import json,sys; s=json.load(sys.stdin)['dna'].upper(); print('>chr3:46368001-46379000'); print(s)" > hg38_slice.fa
samtools faidx hg38_slice.fa
bcftools consensus -f hg38_slice.fa -s HG00137 -H 1 slice.vcf.gz |
  awk '/^>/{print ">chr3_HG00137_h1"; next} 1' > allele.fa
minimap2 -x asm5 -c allele.fa hg38_slice.fa |
  awk 'BEGIN{OFS="\t"} {$1="chr3"; $2=198295559; $3+=46368000; $4+=46368000; print}' > hg38_vs_allele.paf
```

- Aligning to the 11 kb slice avoids a chr3 index; hg38 is the query so it is the
  top row. The renamed contig is because `bcftools consensus` keeps a colon in
  the header. The 2020 S3 VCFs are empty; use the 2022 panel.
- Result: one block `5452M32I5516M`, as the hosted demo's PAF; the CDS translates
  to 215 residues with 31 novel, the same protein as `demos/ccr5/`. HG00137 is
  Δ32/Δ32; HG00101 (Δ32/+) carries it on haplotype 2 only.
- Config shape: `demos/ccr5/config.json` with a `BgzipFastaAdapter` for the
  allele. Figure: chr3:46,373,400-46,373,540 over
  `chr3_HG00137_h1:5,400-5,540`.

## Calls

- **Does the site want the page?** `genomes_proteins` has three CCR5 figures.
- **The allele's gene model**: the hosted one is a hand-built GFF
  (`~/src/protein-figure-builders/ccr5/`). Drop it and let the sequence track's
  translation carry the stop, give the reader a script, or point at the hosted
  GFF.
- Heterozygotes need two assemblies and a phase check: a second page.
