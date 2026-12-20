---
name: a-mate-pair-library-flips-which-orientation-is-normal
description: An RF mate-pair library's true pairs point outward, but the alignments display calls LR normal everywhere, so every true pair paints as abnormal RL and the read cloud keeps them as SV evidence.
---

# A mate-pair library flips which orientation is normal

Long-insert mate-pair libraries (2–10 kb) read outward, so a true pair is RL. LR
is normal throughout (`pairCategory.ts`, `isConcordantFRPair`,
`isConcordantPairRead`), so every true pair paints RL and stays as an arc.
NxTrim BAMs are already FR. Ruled: the setting ships, with option (c), since an RF library
otherwise paints every true pair as SV evidence. The Nextera kit is discontinued, no demo
or test config holds mate-pair data, and the value is legacy SRA and GIAB data.
Test BAM: GIAB HG002 6 kb Nextera mate pair
(`ftp-trace.ncbi.nlm.nih.gov/giab/ftp/data/AshkenazimTrio/HG002_NA24385_son/NIST_Stanford_Illumina_6kb_matepair/bams/`),
every proper pair RL.

- **Detect per library (`LB`) on the main thread and send it with the RPC**, as
  IGV does, with an `auto | fr | rf` override. Per region is wrong: a shallow
  window falls back to FR, the legend needs one answer, a merged BAM follows the
  deeper library. bwa calls several orientations proper in one batch; minimap2
  `-x sr` pairs FR only.
- **(a) Swap LR/RL at encoding**: IGV's way. Here the letters leave the code
  (`scale.domain`, tooltip, chips, tables), so they would lie.
- **(b) A truthful `pairLR` category**: 25–30 files before tests. `colorPairLR`
  is already the neutral grey of a normal pair, a naming trap.
- **(c) Truthful codes, library-resolved meaning**: only the level→category
  table, labels and concordance predicates read the library. No new palette key
  or GPU slot; breaks only where a view mixes FR and RF. Prototype this first.
