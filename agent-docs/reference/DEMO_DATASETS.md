---
name: demo-datasets
description: Which demo data has limits that render as bugs, which datasets were rejected, and which format traps bite a new demo build? Read before swapping a dataset or adding a locus.
audience: internal
kind: dataset
---

# Demo datasets

Each demo's `README.txt` or build script holds provenance, counts and sizes;
hosting is [HOSTING.md](HOSTING.md). This page keeps what those do not say.

## Limits that look like bugs

- **Most `test_data/volvox` fixtures are ctgA-only**, so a ctgB view draws genes
  and nothing else. Both contigs: `posneg_rw{1..4}.bw`, `v{1..4}.cram.bw`.
- **A sliced BAM fades at its cut edge** and looks like coverage. Cut each region
  wider than every window that shows its reads, and point `jb2export batch` at
  the full BAM: most junctions render as empty pileups with a success exit.
- **A `-` strand chain stores query coordinates in reverse-complement space**
  (forward = `qSize - qEnd .. qSize - qStart`).
- **A `plink --maf` floor decides what an LD panel can say.** Both Anopheles 2La
  panels use 0.2, and Gabon's inverted arrangement is 5 of 138 haplotypes, so
  its tag variants fall below the floor.
- **The T2T apes Cactus chains are unnetted and nest**, so a span census reports
  both strands for every ape; count CIGAR-aligned bases.
- **The v2.1 HPRC MAF gives a haplotype one row per copy** (amylase repeats one
  up to eight times). Read v2.1, not v2.0: sites move between them.

## Tried and rejected

- DGRP In(2L)t for an LD triangle; COLO829 for imprinting (LOH at every DMR); the
  GenArk viral hub for Nextstrain (strains differ, except measles NC_001498); a
  GenArk `*_assembly_report.txt` in place of its chromAlias.
- A DENR figure from Dog10K (two 220 bp SINEs is a table) and AMY2B as the Arctic
  low-copy result (the genotype is presence, not copies).
- impg's TPA route for HPRC: `-o gfa` over 200 kb took 14 min and 23.5 GB for a
  window the shipped MAF already draws. Its PAF output is projections onto the
  queried sequence, so it never pairs two non-reference haplotypes.
- A composition tool (`jbrowse transitive-paf`, deleted in `79080af254`): three
  stacked rows need two bands with the reference between them.
- Widening `.blocks`, or `--pick expand` between two polyploids: OrthoFinder's
  pairing of copies is near chance there. The wheat set alone passes
  `--drop-overlapped-blocks`; elsewhere that flag cuts the multi-copy pairings
  the grasses and nightshade figures show (rice under two or more maize blocks
  58.9% to 12.3%).

## Format traps

- **Compare `.fai` lengths before translating names between two builds.** A cacao
  BED renamed I to 1 between builds drew genes at another assembly's
  coordinates.
- **jcvi MCScan rows are anchored on one genome**, so a pair with no counterpart
  there has no row; OrthoFinder is the all-vs-all producer. Use jcvi's
  `--key=ID`: other keys fall back to generated names that join to nothing.
- **Filter organelles and strand `?` before gffread**, which exits with an empty
  CDS file on either.
- **An undeclared assembly in a track's `assemblyNames`** leaves every row of a
  stacked synteny view with no track.
- **`hprc465vsgrch38.aln.paf.gz` is a star** (no pair of non-reference
  haplotypes), and `hprc25272.aln.paf.gz` holds about one pair in five.
- **Use `pgbi.vcf.gz` for an HPRC SV matrix.** `wave.vcf.gz` nests records under
  parents that often have none, so `LV==0` blanks HLA-DRB5; `vcf.gz` has none
  across chr6:32,486,309-32,575,299.
- **taffy dies on a byte-cut slice**, and `taffy view -r` past a contig's end
  writes an empty MAF and exits 0. `maf2bed --summary` needs v0.6.0.
- **Dog10K is canFam4**; treat any dog coordinate from a paper as canFam3.1. Only
  the Manta aggregate carries DUP and INV. Haplotype rows are 1-based
  (`HP1`/`HP2`), and FLARE palettes key on the ancestry name, not its code.
- **Don't hand-write aliases for an INSDC assembly**: `datasets download genome
  accession <acc> --include gff3,protein,seq-report`, then `dataformat`. GenArk
  hubs key on RefSeq accessions and need no aliasing.
- **Zenodo serves a file and its index from separate URLs**: `bcftools view
  … "$DATA##idx##$INDEX"`.

## Sources worth knowing

- **1000 Genomes 30x CRAMs**:
  `https://s3.amazonaws.com/1000genomes/1000G_2504_high_coverage/data/<ERR>/<sample>.final.cram`,
  range and CORS on; genotypes from EBI's 2022 phased panel.
- **FinnGen R12** has no CORS: slice with remote `tabix -h`, then `bgzip` and
  `tabix -C`, then `scripts/deploy-demo.sh`.
- **A tumour CRAM without its reference**: `samtools view --input-fmt-option
  required_fields=0x87F -F 1540 <url> <region>`.
- **ada mirrors kiddlabshare** at `/mnt/sdb/cdiesh/dog10k-mirror`.
- **COLO829 chain 1** (RARB, BICC1, TRHDE) is confirmed independently only by the
  Valle-Inclan 2022 truth set (`truthset_8`, `_43`, `_7`); every other line of
  evidence reads the same ONT molecules.
- **Two hosted HPRC configs come from two repos**: `demos/hprc/config.json` from
  here, `pangenome/hprc-grch38/config.json` from jb2hubs. No gate sees one go
  stale, so fetch the live one before calling it out of date.
- **A third-party URL in `demos/*/config.json` has nothing watching it.** Name
  the gate that catches a break before adding one.

Count what the data can show before rebuilding a figure on better data, and again
before deleting one.
