---
name: sbx-duplex-yc-detail-decode
description: Roche SBX duplex reads carry a YC tag recording what each strand read at a discordant base; the feature detail panel does not decode it, so a click cannot tell a mutation from a single-strand artifact.
---

# SBX duplex reads: decode `YC` in the feature detail panel

Roche SBX-D reads are duplex consensus, and the `YC` aux tag says what each
strand read at a discordant base: an alt on both strands is a mutation, on one
with a damage signature an artifact. Today the panel shows the raw string.
Build a decoder and its decode in `AlignmentsFeatureDetail/tagInfo.ts` (tail
lengths and owning strand, concordant count, each discordant position as its
R1/R2 pair). Main thread only, no arrays.

## The tag

Spec `docs/interpreting-sbx-d-reads.md` and decoder `common/yc_decode` in
`github.com/Roche-AXELIOS/XOOS`.

- `{left_tail}{delim}{duplex}{delim}{right_tail}`; delimiter `+` means R1
  supplied that tail (or none), `-` R2. Absent or empty means simplex.
- In the duplex a number is a concordant run and a letter one discordant
  position; uppercase consumes a consensus base, lowercase is a consensus gap.
  Both index the same 26-entry table:

  ```
  kDecodingR1 = "ACCGTTGTAGG-A--C-ACT-GATC-"
  kDecodingR2 = "AACACGGA--TAC-G-CGGT-CT-TT"
  ```

- **Read orientation.** A reverse-strand record's tag is reverse-complemented
  through `kComplement` / `kGapComplement` (not by complementing the pair) and
  soft clips trimmed before it maps to the reference.
- Unit cases: `4+13-3`, `+1WK1I1L+`, `+1KM3L+2`, `9++`.

Roche's released Giraffe-aligned HG002 BAM carries it on every read (1M
checked). A 30 kb MTHFR slice is on ada at
`~/sbx/slices/HG002.chr1_11780000_11810000.bam`. QUAL there is a pure function
of the class (39, 5, 22), so the mismatch fade and **Base quality** coloring
already show the classes; a calibrated-QUAL run would not.

## Declined

Mocked on 14 HG002 reads and put to a cold review: 6,335 of 11,247 single-strand
alt calls draw nothing, but at most 6 sit at one position and base, so they are
artifacts.

- **Split-strand pileup**: the strands were never aligned on their own, and the
  blank tails read as deletions.
- **Discordant marks, outlined bases, thickness or coverage by strand support**:
  each needs non-consensus entries in the mismatch arrays coverage, sort and
  export read, for a few reads per site.
- **An "SBX duplex" color scheme**: base quality already paints it, and it would
  lie on a calibrated-QUAL BAM.
