---
name: region-too-large
description: How does the byte/density gate raise the "region too large" banner and hold off the fetch? One measurement inside every gated fetch, one derived verdict, one boolean for force-load.
kind: spec
---

# The region-too-large gate

A gated display's worker asks the adapter's index for a region's byte size
before downloading. Over budget refuses and shows the "region too large"
banner; canvas adds a feature-density axis on the same banner. Force-load turns
both off for the track.

## How the verdict is built

**Neither budget is an RPC cache key.** `resolvedByteLimit()` and the feature display's
`maxFeatureDensity` travel as call-site arguments, never in `rpcProps()`, where
a swing at 20 kb or on force-load would be a full refetch. Raising a budget
refetches the refused region; lowering one re-banners from the stored
measurement with no RPC.

A linear display issues no separate estimate RPC. `CoreGetRegionByteEstimate`
serves the track export, `jb.getFeatures`, and the circle's chord variant
display, whose `CoreGetFeatures` takes no budget (`installChordFetch`).

## Measurement follows the viewport

The verdict is the last measurement, and the fetch always takes the next one.
Ungated, every fetch measures before it downloads. Gated, the fetch skeletons
skip only on `gateSkipsMeasuredViewport` — the banner is up *and* the
measurement already describes the viewport on screen — so a blocked display
runs one fetch per settled viewport that stops at the gate. Skipping
unconditionally freezes the estimate; never skipping spins on the
`fetchGeneration` bump.

**The density budget counts top-level features per pixel.**
`LinearBasicDisplay` defaults to 10, so a whole bacterial genome draws (E. coli
K-12's 4,751 top-level features over 4.6 Mb are 3.2/px at 1,500 px); the
variant display's records band keeps 1 (ADR-037). At 10, human RefSeq GFF3 at
whole-chromosome zoom passes the density axis and only the byte
gate refuses it: chr1 is 5.5 MB by the index, over `fetchSizeLimit`'s 5 MB,
while chr10 and chr17 are 2.8 MB and draw.

## The sub-floor budget tier

Below `AUTO_FORCE_LOAD_BP` the byte budget is multiplied by
`SUB_FLOOR_BYTE_BUDGET_FACTOR`. An off-switch would be bypassable, since a
region over budget below the floor was over budget at the floor too; but the
estimate stops moving below a BAI's 16 kb bins, so the banner's advice is
unactionable:

**A deep BAM over a small genome stays bannered at every zoom with a BAI**, while
a CSI built with `samtools index -c -m 10` and a CRAM keep shrinking. Over
SARS-CoV-2 (29,903 bp) a 2 kb window estimates 12.2 MB on a 5,000x BAI file
against a 10 MB budget, 4.0 MB on the CSI and 1.7 MB on the CRAM; at 50,000x,
112.4, 37.0 and 15.7 MB. Force-load drew every 5,000x run; a 50,000x whole genome
takes about 20 s and 3 GB of worker heap. **Raising `fetchSizeLimit` on the
adapter to 60 MB draws a 5,000x file at every zoom and a 50,000x one from 2 kb
in.** `probe-amplicon-depth.ts` takes the numbers.

**Alignments keep the doubled budget; a wider one and an off-switch were both
tried and declined.** Index bytes do not rank loads across index
kinds: the 50,000x BAM's 2 kb window estimates 112.4 MB and drew in 4.9 s on
0.9 GB of worker heap, while the same depth's CRAM estimates 108.4 MB for the
whole genome, the 18 s and 3 GB row that lost a renderer in one run of six. No
single budget applied to both windows alike passes the first and stops the
second.

- **A fetch reads the screen plus half a screen each side**, so a view just
  under 20 kb fetches about 40 kb, the whole of a 30 kb genome. With no budget
  under the floor, one zoom-in from the whole-genome banner loaded it unasked;
  with a 120 MB one, a factor of 24 over the alignments adapters' 5 MB
  `fetchSizeLimit` default, the CRAM's 108.4 MB did the same.
- **With no budget nothing is measured**, so the stored estimate goes stale under
  the floor.

## A budget has a scope

`gateByteLimit` is what one **region** may cost, so a region set reduces by max
(`measureRegionBytes` worker-side, `commitFetchBytes` main-side) and a view
where every region fits is never refused for their sum.
`CoreGetRegionByteEstimate` takes a required `scope`: the save dialog asks
`wholeRequest`, because a save is one download, and so does the chord variant
display, because the circle holds every region's records at once.

## Shared primitives

**Hooks a display may override.** `gateEnabled` (a literal, checked by
`check-gated-adapter-budgets`); `densityTooLarge`; `byteGateAdapterPath`;
`byteGateAdapterConfig`. `FeatureGateMixin` composes after
`MultiRegionDisplayMixin()`; `no-restricted-syntax` fails the other order, whose
cost is a silently off gate.

**The budget.** `resolveByteLimit` takes the `fetchSizeLimit` written on the
display (`writtenFetchSizeLimit`), else the adapter's at `byteGateAdapterPath`,
else the display's default, and doubles it below the floor. A config snapshot
omits a slot at its default, so writing a display's default number reads as
writing nothing and the adapter's limit applies. Consumers read
`resolvedByteLimit()`. The table below is what applies with nothing written.

<!-- BEGIN GENERATED GATED_BUDGETS -->

_Generated by `pnpm autogen` — edit the source, not this block._

<!-- prettier-ignore -->
| tier | value | applies to |
| --- | --- | --- |
| adapter slot | 5 Mb | `BamAdapter`, `BcfAdapter`, `CramAdapter`, `SplitVcfTabixAdapter`, `VcfTabixAdapter` — whatever display they are under |
| display slot | 5 Mb | `LinearBasicDisplay` — every inheriting adapter under this display |
| display slot | 5 Mb | `LinearMultiRowFeatureDisplay` — every inheriting adapter under this display |
| display slot | 5 Mb | `LinearMafDisplay` — every MAF adapter, none of which declares its own, so this is the whole budget |
| display slot | 20 Mb | `LDTrackDisplay` — PlinkLDTabixAdapter, which declares none, so this is the whole budget |
| display slot | 5 Mb | `LinearWiggleDisplay` — every inheriting adapter under a quantitative track, such as a tabix or bigBed feature file plotted by score |
| display slot | 10 Mb | `GCContentTrack` — GCContentAdapter under the GC track's LinearWiggleDisplay, a byte per base scanned |
| display slot | 1 Mb | `baseLinearDisplayConfigSchema` — every inheriting adapter under every other display |

Adapters with no `fetchSizeLimit` of their own, which therefore take whichever display row applies: `BedGraphTabixAdapter`, `BedTabixAdapter`, `BgzipMafAdapter`, `BgzipTaffyAdapter`, `BigBedAdapter`, `BigMafAdapter`, `CrisprGuideAdapter`, `GCContentAdapter`, `GWASAdapter`, `Gff3TabixAdapter`, `GtfTabixAdapter`, `HtsgetBamAdapter`, `MafTabixAdapter`, `MotifListAdapter`, `MultiWiggleAdapter`, `PlinkLDAdapter`, `SequenceSearchAdapter`.

<!-- END GENERATED GATED_BUDGETS -->

**The byte axis has no floor.** Where the estimate goes flat is a property of the
file: 100 kb for a volvox MAF, 7.8 Mb for a sparse SV VCF.
