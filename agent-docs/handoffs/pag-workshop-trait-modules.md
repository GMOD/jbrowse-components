---
name: pag-workshop-trait-modules
description: The yearly PAG JBrowse 2 workshop gets rebuilt around crop and livestock traits followed down to their structural alleles - tomato copy number first, then rice GWAS to qSW5, cattle POLLED, more copy-number loci and old-assembly markers. Each module waits on a data check.
---

# PAG workshop: trait modules for breeders and animal geneticists

Colin, 2026-12-11: the team runs a JBrowse 2 workshop at the Plant and Animal
Genome conference every year (next likely January 2027, San Diego), and so far
it has shown a basic genome viewer. The aim is to reach
biologists, plant breeders and animal geneticists through the tasks they do.
He asked for modules orthogonal to the existing tutorials or extending them,
liked the Lippman lab's tomato copy-number work as one example ("we can do
multiple"), and asked for this handoff. Each module waits on a data check (a
public GWAS table and its reference, which assemblies carry which POLLED
allele, expression per accession) before any page is written.

## The spine every module follows

From three reviews (feasibility, PAG audience, adversarial), all agreeing:

- Start from the trait, end at the structural allele: association peak or
  known trait gene, then the panel's genotypes, then the graph and lanes as
  the payoff, never as the entry fee
- Every step before the graph uses files attendees already have (a GWAS
  table, a VCF, a GFF, a sample sheet), so they can repeat it on Monday
- Each module reproduces a named paper's figure, stated first
- Graph steps get a screenshot fallback: the graph plugin, conference wifi and
  unknown laptop GPUs are all on that step's critical path
- Close with attendees loading their own table, VCF and GFF and leaving with a
  shareable URL (`ideas/ready/tutorial-serving-your-labs-data.md`)

## Modules

### Tomato copy number (Lippman lab) - extends `pangenome_tomato.md`

- Already built: fw3.2 (_SlKLUH_ tandem unit, Alonge et al. 2020 Fig. 5B) and
  sb1 (_STM3_), graph plus four-assembly lane stacks counting copies, in
  `website/docs/tutorials/pangenome_tomato.md` §"Count SlKLUH copies at fw3.2"
  and §"Count STM3 copies at sb1"
- Usable as the workshop's first module nearly as-is
- Open: the consequence. Alonge et al. Fig. 5C shows expression rising with
  copy number; a per-lane expression band would close the loop from copies to
  phenotype. `laneLayers`
  (`plugins/linear-comparative-view/src/MultiWaySyntenyDisplay/laneLayerConfigSchema.ts`)
  draws one band per lane from that lane's genome's own track; untested with
  RNA-seq. Needs: public RNA-seq for Micro-Tom, Heinz1706, VF36, M82 (or the
  accessions Alonge et al. measured), aligned per assembly offline
- Open: the tutorial notes this M82 assembly has three copies at fw3.2 where
  Alonge et al. report two; say why on stage or pick the assembly that agrees
- Candidate second Lippman locus: Benoit et al. 2025 (Nature, Solanum
  pan-genome across ~22 species, paralogues as contingencies in crop
  engineering). Unchecked: which loci it figures, whether the assemblies and
  annotations are public with range-request hosting, and whether a paralog
  pair reads on lanes

### Rice grain width, GWAS down to qSW5 - extends `pangenome_rice.md`

- The tutorial already colours three grain-width alleles at _qSW5_ and sorts
  the callset at _SD1_, but starts from the gene, not the trait
- Add above it: a Manhattan track for grain width (Huang et al. 2010, Nat
  Genet 42:961; the 3K Rice Genomes panel recovers it), the Gramene QTL
  interval, and the panel's genotypes sorted at the lead SNP and coloured by
  phenotype and subpopulation from a sample sheet (the pattern of `bxd_qtl.md`
  and `dog10k_selection.md`)
- No code needed. `GWASAdapter` reads a tabix BED-like table with a p-value
  column (`plugins/gwas/`)
- Check first: whether a public GWAS summary table exists or must be run
  offline (GEMMA or plink on SNP-Seek genotypes and phenotypes), and which
  reference its coordinates are on (IRGSP-1.0/MSU7 versus the page's AGIS-1.0)

### Cattle POLLED - extends `pangenome_cattle.md`

- The tutorial has _KIT_, _HSPA1A_ and _TAS2R46_; no POLLED section
- POLLED on BTA1: the Celtic allele (a 212 bp insertion-deletion) and the
  Friesian allele (an ~80 kb duplication), Medugorac et al. 2012 (PLoS ONE,
  doi:10.1371/journal.pone.0039477) and Rothammer et al. 2014
- Angus is a Celtic-polled breed and already a lane in the tutorial; check
  which assemblies in the graph carry which allele and whether any carries the
  Friesian duplication
- Optional top layer: a BovineSNP50 polled GWAS and the Animal QTLdb interval
  as tracks, so the animal half of the room gets the same peak-to-allele shape

### More copy-number trait loci (pick by data, not by wish)

Each needs assemblies that resolve the tandem copies; none is checked:

- Soybean _Rhg1_: copy number of a 31 kb repeat sets cyst-nematode resistance
  (Cook et al. 2012, Science). Breeders know it
- Wheat _Vrn-A1_ and _Ppd-B1_ copy number (flowering time); the wheat
  pangenome assemblies, and `ideas/waiting-on-a-number/wheat-2nvs-introgression-tutorial.md`'s
  pipeline, may provide lanes
- Pig _KIT_ Dominant White duplication; needs a pig pangenome or several pig
  assemblies
- Chicken pea comb, a _SOX5_ intron duplication (Wright et al. 2009)

### Markers from an old assembly version - new page

- Breeders' SNP-chip markers and QTL intervals sit on superseded assemblies
  (IWGSC v1, ARS-UCD1.2, MSU7/IRGSP-1.0); no tutorial covers carrying them over
- Today: a two-panel `LinearSyntenyView` over a chain (`ChainAdapter`), old
  markers on top, new genes below. No code
- No in-track projection exists (two reviewers searched); the page must say
  features are shown beside the new assembly, not lifted into it. Projection
  through the chain's CIGAR in the worker is weeks of work; partial machinery
  in `plugins/linear-comparative-view/src/SyntenyFollow/cigarMapSpan.ts`
- Needs a chain: ARS-UCD1.2 to 2.0 or IRGSP-1.0 to AGIS-1.0, or one built
  with minimap2

## Declined or folded in, with the reason

- Presence/absence matrix: already built in `pangenome_arabidopsis_genes.md`;
  a crop rerun is optional
- Chromosome painting, plant CG/CHG/CHH methylation, multi-way synteny:
  covered by `bxd_qtl`/`local_ancestry`, `bisulfite`, `multiway_synteny_*`
- Marking 1:many synteny fans as WGD: inference, not visualization
- Expression atlas, assembly-review preset: shrugs for breeders
- Grouping lanes by phenotype: lanes take `rows.sort` and `rows.colors` but no
  groups (`laneRowsConfigSchema.ts`); write the order offline unless the
  workshop proves it needs groups (days of code)

## Spike state, 2026-12-12

Colin's added principles: high-density many-sample figures; modern results
beside classical ones; complex but tractable and interpretable (graph views of
tandem arrays are hairballs, so the payoff is straight lanes, counts and
sorted sample rows). He approved UMD3.1→ARS-UCD1.2 for old markers and a
count that misses Hermisdorff's. Every branch below was reviewed by Opus, fixed
where it said so, rebased on main and left unlanded; data is under
`s3://jbrowse.org/demos/pag_spikes/<module>/` and ada `~/work/pag-spikes/`.
Scratch reports and screenshots were in the session scratchpad
(`/tmp/claude-1001/s/741912785577/scratchpad/`), which a reboot clears.

- Soybean Rhg1, the strongest: `worktree-agent-aa82018201e5e2ed0`. Lanes of
  Jack ("3 of ~11 copies assembled"), Peking (3 copies, each with RAC, Bayless
  2019) and Wm82; 123-line read-depth heatmap sorted by copy number, typed by
  RAC reads plus alpha-SNAP alleles (26 Peking, 26 PI 88788, 5 unknown), GRIN
  NEMATCYST_3 ratings for 88. Depth matches Lee 2015 Table S1 for 15 of 17
  independent runs; SRR1784857/58 look swapped at deposit (shown as deposited).
  Open: `LinearMarkDisplay` draws one row-attribute strip (`rowAttributesOf`,
  `plugins/marks/src/LinearMarkDisplay/markPlot.ts`), so no copy-number strip;
  the heatmap fills a third of the width; resistance needs Rhg4 too, so don't
  imply a dose-response
- POLLED: round one (Celtic, 232 assemblies) `worktree-agent-ac2c02ca2994c8839`;
  round two fixed `worktree-agent-ad30b93c520065918`. 985 Swiss animals
  region-sliced from ENA BAMs: 34 Friesian carriers (GC-corrected depth plus
  junction reads), 98 Celtic. Nanopore trio (Upadhyay et al. 2025, PRJEB98370)
  reproduces their Fig. 3d. Open: the junction figure draws end-then-start
  without a label and its two coverage axes differ; re-read whether the parents
  were "polled × polled"; horn status is by breed only; Guarani and yak not
  reached (ENA throttled ada)
- Rice: `worktree-agent-a1bdf17ce9a5f38b0`. Zhao 2011 scan reproduces Supp.
  Fig. S21d; indica lead 656 bp before GW5 (LOC4338011); within indica 34/35
  wide vs 0/10 narrow carry G. Open: the one 44K SNP draws as a 16 kb band; the
  seed-width strip is too thin; the causal deletions sit ~5 kb upstream of the
  tag SNP; a 3K grain phenotype may exist via SNP-Seek genebank data
- Tomato fw3.2: round two `worktree-agent-a71051f208fce99b4`. Depth from four
  M82 seed sources sits ~3x the flanks across the whole 50.4 kb unit, matching
  Shi 2026's three copies; MAS2.0 and SollycM82 collapsed to one;
  GCA_040143505.1 numbers chromosomes by length (its Chr7 is ch03). Phrase it
  as reads settling the lanes, "M82 likely carries a triplication", not as
  contradicting Alonge; long reads spanning both copy junctions would settle it.
  Expression reproduces Fig. 5C from one to two copies only, confounded by
  group. Open: report M82 as one pooled row (TS-228 alone reads 4); panel counts
  are 30/33/6/1; shrink the panel to ~15 rows; commit the expression chart
  script with a well-expressed control gene
- Old markers: `worktree-agent-adb97c6140eeb4e5c`. EVA plus UMC remap,
  chain-split classes; chr6 zoom. The classes describe one chain, not the
  assemblies; Hermisdorff is not reproduced. Open: grey ribbons bury the moved
  block, the panels differ in scale, `chr1b` shows "No tracks active"

A Fable cross-module review ranked soybean, POLLED (Friesian trio), rice,
tomato, old markers, and proposed for two hours: rice hands-on, soybean as a
shared session, tomato as one slide, POLLED as a demo (ONT over conference
wifi is a risk), the own-files close, old markers as a pointer.

## Next

- Colin's calls: the module set and order, and the cuts (the 985-row POLLED
  figure, the Celtic graph loop, the 3K rice rows without a phenotype, old
  markers as a live module)
- Then a figure-polish round per kept module from the open items above, and
  the session plan with fallback screenshots
