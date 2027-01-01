---
name: a-spec-opens-the-exons-of-a-gene
description: "A linear view with introns collapsed is reachable only through a right-click and a dialog, so a spec clicks its way there or pastes every exon range into `loc`; a launch key naming a gene and its track would say it. Waits on the spelling."
---

# A spec opens the exons of a gene

"Collapse introns..." on a gene opens a view of its exons alone. No launch key
says that, so the docs' own figures go around it: `tcga/mutations_pik3ca_grouped`,
`tcga/mutations_cdh1_histology` and `gene_track_collapse_introns` script the
right-click and the dialog (the last one is about the menu and should), and
`tcga/mutations_pik3ca_lollipop` pastes 20 exon ranges into `loc`, 439
characters that name no gene. An agent writing a spec has only the second way.

## Proposed

`loc` also takes an object, since it is the key that frames intervals:

```json
"loc": { "exonsOf": "PIK3CA", "track": "MANE.GRCh38.v1.4.refseq", "pad": 50 }
```

- `track` names the annotation, as the same gene has other exons in another one.
  Unset, it is the track the name search hit.
- `transcript` picks one; unset is the union of all, as in the dialog.
- `pad` defaults to the dialog's 100 bp. A minus-strand gene reads 5' to 3', as
  the dialog defaults it, with `flip: false` to turn that off.

**The call is the spelling**: an object on `loc`, or a key of its own. Not
`regions`, which takes whole chromosomes and is ignored beside `loc`.

## What the work is

- The region math is done and pure: `collapsedRegionsFor`
  (`plugins/features/src/LinearBasicDisplay/CollapseIntronsDialog/util.ts`)
  takes transcripts, an assembly, a padding and a flip.
- **Getting the transcripts is the real work.** The menu reads them off the
  feature that was clicked, through a loaded display (`fetchFullFeature`). A
  launch has neither: a name search returns a location and a track, no exons. It
  has to fetch that track's features at the hit and pick the one whose name
  matches, before any display exists.
- The linear view cannot import `plugins/features`, which depends on it. The
  region math moves down to the linear view or core, or the features plugin
  answers through an extension point.
- The dialog also shows only the chosen gene and opens its isoforms
  (`seedSoloInTracks`, `seedExpandedGeneInTracks`). Decide whether the launch
  does too; a figure can already say it with a `filter`.
- A name with no hit, or a gene with one exon, reports as a bad `loc` does now.
- `lgvLaunchKeys`, `applyInit`, the session spec schema, the URL form and
  `jb2export --loc` all read `loc` as a string today.

Done when the two TCGA figures drop their click steps and the lollipop figure
drops its list, each matching today's picture.
