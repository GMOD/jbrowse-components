---
title: Sequence search
description:
  Search the reference sequence for a pattern, CRISPR guide, or named motif list
guide_category: Sequence tools
---

**Sequence search...** in the linear genome view's menu searches the reference
sequence and adds the hits as a new track. It works with or without a sequence
track open, and has three modes:

- [**Sequence pattern**](#sequence-pattern): one DNA motif or regex
- [**CRISPR guide RNAs**](#crispr-guide-rnas): candidate guides and their PAM
  sites
- [**Motif list**](#restriction-enzymes-and-other-named-motifs): many named
  motifs at once, such as restriction enzymes

The track scans the region in view. Zoomed out past the display's
[fetch size limit](/docs/config/linearbasicdisplay/#slot-fetchsizelimit), it
shows a "region too large" message with a **Force load** button instead.

## Sequence pattern

The field is a regex, so `GAATTC` matches exactly and `TATA[AT]A[AT]` matches
either variant. The search covers both strands and ignores case unless you
untick those boxes.

Most restriction sites are palindromic, reading the same on both strands, so
such a hit is reported once, with no strand. This works for a pattern of plain
`ACGT`, since regex syntax has no reverse complement.

IUPAC codes are not regex, so `N` matches a literal N. For a site with them, use
[Motif list](#restriction-enzymes-and-other-named-motifs).

## CRISPR guide RNAs

Choose an enzyme preset, SpCas9 (`NGG`), SaCas9 (`NNGRRT`) or Cas12a (`TTTV`),
or **Custom** to set the PAM, its side, the guide length and the cut offset. A
checkbox keeps only guides with 40-60% GC and no poly-T run.

<Figure src="/img/sequence_search/crispr_guides.png" caption="SpCas9 guides on both strands under the reference sequence, each a protospacer box with its PAM in red and a tick at the cut. One guide's details are open." />

A staggered cutter such as Cas12a draws a pair of cut ticks. Two of the fields
in a guide's details are flags:

- **`hasPolyT`:** the guide has a `TTTT` run, which terminates transcription
  from the pol III promoters guides are usually expressed from.
- **`softMasked`:** the reference has the protospacer in lower case, which marks
  it as repetitive.

Neither says how specific a guide is. That takes a genome-wide search, and this
mode scans only the region in view. A protospacer that reaches into an assembly
gap is skipped.

To order oligos, use **Save track data...** on the track's menu. The GFF3 export
has the guide sequence, PAM, cut positions and flags as attributes.

## Restriction enzymes and other named motifs

**Motif list** takes one motif per line, in the notation REBASE uses, with an
optional name and an optional cut marker:

```text
# name  site
EcoRI   G^AATTC
BamHI   G^GATCC
PstI    CTGCA^G
BsaI    GGTCTC(1/5)
```

The cut marker takes two forms:

- **`^`** marks the top-strand cut inside the site. In a palindromic site the
  bottom-strand cut mirrors it.
- **`(n/m)`** is for the type IIS enzymes that cut _downstream_ of their site
  (BsaI, BsmBI, BbsI, SapI, AarI). `n` and `m` count from the site's 3' end to
  the top- and bottom-strand cuts, and negative numbers count back into the
  site.

Sites may use
[IUPAC ambiguity codes](https://www.bioinformatics.org/sms/iupac.html) (e.g.
`GGTNACC`). A site with no name is named by its sequence, and blank lines and
`#` comments are ignored. The panel opens with common cloning enzymes; replace
them with any set of motifs, such as primers or adapters.

Each hit reports both cut positions and whether the enzyme leaves a 5' overhang,
a 3' overhang or a blunt end. The strand checkboxes appear when the list has a
motif that is not palindromic.

**Launch as one track** puts every motif's hits in one track, told apart by
name, and **Launch one track per motif** gives each a separate track.

<Video src="/media/ui/sequence_search_motifs.mp4" caption="Sequence search from the view menu in Motif list mode, three enzymes kept, and a track per enzyme." />

## Ship a search in config.json

A search launched from the menu is stored in your session. To show one to
everyone who opens your JBrowse, write the same adapter into `config.json` as a
`FeatureTrack`. It names no file, since the assembly supplies the sequence. Each
adapter's page opens with a whole track config:
[](/docs/config/sequencesearchadapter), [](/docs/config/motiflistadapter) and
[](/docs/config/crisprguideadapter).

## See also

- [](/docs/user_guides/blat)
- [](/docs/user_guides/sequence_track)
- [](/docs/user_guides/feature_sequence)
- [](/docs/config_guides/file_types#computed-from-the-reference)
