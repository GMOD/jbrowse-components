---
name: sv-review-portal
description: The SV review portal is built (variant-review-portal, with COLO829 and HG008-T portals hosted). Still unbuilt are an in-process PNG in place of `rsvg-convert`, one bundled CLI file, a cohort card for a multi-sample callset, and read-vs-ref as a launch input.
---

# SV review portal

[variant-review-portal](https://github.com/cmdcolin/variant-review-portal) turns
a VCF and the images `jb2export batch --manifest` draws into a review queue.
Hosted over COLO829 SVs (https://jbrowse.org/demos/colo829_review/), COLO829
coding variants (`colo829_snv_review/`) and HG008-T SVs (`hg008_review/`,
PacBio HiFi; NCBI answers four parallel jobs with 503, so `--jobs 2 --resume`).
A card groups junctions only where the caller wrote `EVENT`
([ADR-140](../../architecture-decision-records/adr-140-sv-analysis-is-not-ours-to-ship.md)),
and draws an allele only where a tool outside JBrowse built one
([ADR-137](../../architecture-decision-records/adr-137-jbrowse-shows-sv-evidence-and-does-not-infer-alleles.md)).

## Unbuilt

- **The PNG without the second process.** `rsvg-convert` is 15% of a render,
  `Canvas.toDataURL` layers it then decodes again are 5%, and a reader installs
  it by hand. An in-process rasteriser moves every figure's antialiasing, so it
  is a decision about the figure corpus first. Network is 29% and codec WASM
  10%, which a native renderer would not touch.
- **One bundled CLI file**, for the 3 s of module loading before a single
  image's first fetch. `--help` and `batch --dryRun` already take 0.05 s.
- **The cohort card.** A multi-sample callset has no tumor and normal: the card
  is the genotype matrix over the site above the reads of one carrier and one
  non-carrier, samples read off `GT`. `sv_multisamples` does that by hand for
  _RHD_; 1000 Genomes common SVs over a gene are the driver.
- **Read vs ref as a launch input**, the one with a design in it, below.
- **Mappability of the flanks**, the one review signal with no count behind it.
  `mappability_qc.md` §"the number behind it" has the Umap command; a genome
  with no Umap track falls back to the MAPQ 0 fraction at the breakend.

A callset of 25,000 records is five to six hours at four processes, and nobody
reviews that many cards: there the manifest is the product.

## The allele row is a BAM record

The cancer_sv demo draws der(3) from four hosted files and a config entry for
one allele, which a hundred events cannot take. Callers already write the same
information as a BAM of contigs:

| Producer | File | How a record finds its contig |
| --- | --- | --- |
| sawfish | `contig.alignment.bam` | QNAME is the VCF ID up to its third number |
| GRIDSS | `<out>.assembly.bam`, contigs as soft-clipped reads with `SA` | `BEID` |
| SvABA | `<id>.contigs.bam` | by position |
| an assembly | `minimap2 -a ref.fa contigs.fa` | by position |

"Linear read vs ref" draws one such record as a synteny view over a temporary
assembly, inferring nothing. Its only way in is a read's context menu: no
session spec, URL parameter, `jb` call or `jb2export` mode reaches it.

The piece is a `LinearSyntenyView` launch named by a track, a record name and a
locus to find the record at; the SV inspector's row menu, the portal and an
agent all take it from there.
[route-as-a-launch-input](../ready/route-as-a-launch-input.md) stays the answer for a
structure with no sequence behind it. HG008-T (HiFi) is the sawfish driver. A
contig through segmental duplication draws like a unique one unless the row
colors by MAPQ.

## Which callers group junctions

JBrowse reads the standard `EVENT` and nothing else; the SV inspector guide has
the `sed` that renames Severus's `CLUSTERID`.

| Caller | Groups junctions with |
| --- | --- |
| HG008 V0.5 benchmark, VCF 4.4 | `EVENT`, `EVENTTYPE` |
| Manta, DRAGEN SV, SvABA | `EVENT`, at most two junctions |
| sawfish | `EVENT`, on one multi-breakpoint call |
| GRIDSS / GRIPSS | pairwise `BEID`, `LOCAL_LINKED_BY` |
| Severus | `CLUSTERID`, a breakpoint-graph component |
| Dysgu | `GRP`, a graph component |
| LINX | `clusters.tsv`, `links.tsv` chains |
| Sniffles2, cuteSV, nanomonsv, SAVANA, DELLY | nothing |

## Counting support: what was measured

`batch` writes `links` (split reads joining panels) and `alt` (reads with the
record's ALT). Each rule was set against the callers' own depths:

- **The ALT alone, not any mismatch**: on COLO829's 238 coding variants any
  mismatch put a read in the normal on 145, the ALT alone on 60.
- **A deletion of 50 bp or more is a gap of half its length**: counting any gap
  over its first base moved nine large deletions to "in the control too".
- **An insertion of 50 bp or more counts anywhere in the flank**: at the
  caller's exact position 24 of 35 read 0. It over-counts where a germline
  insertion of the same size is in view (`i_240`).
- **`batch` loads panels as `force:true`**: without it COLO829's chr12 normal
  drew "Region too large", which beside connectors reads as no support.
