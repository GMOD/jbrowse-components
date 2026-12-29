---
title: SV inspector view
description: Structural variant spreadsheet and circular view
guide_category: Views
---

The SV inspector is a combined variant table and whole-genome circular view for
triaging structural variant calls. For an end-to-end walkthrough on real cancer
sequencing data, see the
[C-GIAB tutorial](/docs/tutorials/sv_visualization_cgiab).

Launch it from the **Add** menu in the main menu bar; an import form then asks
for your SV data.

<Figure caption="Launching the SV inspector from the Add menu." src="/img/sv_cgiab/translocation_sv_inspector_start.png" />

The import form reads these files, gzipped or not, up to 100 MB unzipped:

- VCF and BCF
- BED and BEDPE
- STAR-Fusion results, detected from the filename (`star-fusion`,
  `fusion_predictions`) or the `#FusionName` header line.
  [](/docs/tutorials/k562_fusions) walks one from the table to the reads

For a file whose name does not give its type, pick the **File Type** by hand.
**Open from track** reads a track already in the session.

## Record types and compatible callers

The SV inspector is best for long-range records: `SVTYPE=BND` breakends, the VCF
specification's way to write a translocation, or the `SVTYPE=TRA` some callers
use instead. Compatible callers include:

- Short-read: Manta, Delly, Lumpy
- Long-read: pbsv, Sniffles

Deletions and duplications load into the table too, but most have no chord. A
chord runs between a record's two ends, which at whole-genome scale usually fall
on the same point.

## Example workflow

Load this
[VCF of translocation events](https://jbrowse.org/genomes/hg19/skbr3/reads_lr_skbr3.fa_ngmlr-0.2.3_mapped.bam.sniffles1kb_auto_l8_s5_noalt.new.vcf)
called from the SKBR3 breast cancer cell line
([published data](https://schatz-lab.org/publications/SKBR3/)). Paste the URL
into the import form and select hg19:

<Figure caption="The SV inspector import form with a VCF URL pasted." src="/img/sv_inspector_importform_after.png" />

## SV inspector results

The file opens as a searchable table, one variant per row, beside a circle with
a chord per variant.

<Figure caption="A loaded callset: a row per call in the table, and a chord per call in the circle." src="/img/sv_inspector_importform_loaded.png" />

- **Click a row**, or step with the up and down arrow keys, to highlight its
  chord and show its breakpoints in a linear genome view below.
- **Click a chord** to scroll the table to its row and
  [open both breakends](#opening-a-calls-breakends).
- **Search rows** and the dropdowns above the table narrow the chords along with
  the rows. The search matches the names in the file, so where they start with
  `chr`, `chr1:` with the colon finds chr1 without chr10 to chr19.
- **Click a class in the legend** under the circle to show only that class, and
  more classes to add them. Clicking the last one again shows all. The **Filter
  by SV type** dropdown holds the same selection.

The legend counts each class among the rows on screen. A hollow swatch marks a
class with no chord to draw at the current zoom.

<Figure caption="A search for X in the table. The circle draws only the calls still listed." src="/img/sv_inspector_importform_filtered.png" />

What you need: a file of structural variants, such as a VCF, a BEDPE or a
STAR-Fusion table, and its genome in JBrowse. The video starts with no view
open.

<Video src="/media/sv/inspector_route.mp4" caption="The SV inspector from the Add menu: the import form, the table and circle it opens, and a table filter that filters the chords too." />

## Rearrangement events

A complex rearrangement is several junctions, and some callers list which ones
belong together in VCF 4.4's `EVENT` key; the C-GIAB benchmark and DRAGEN both
write it.

- **Filter by event**, a dropdown that appears when the file has the key, lists
  each event with its record count and chromosomes. Choosing one narrows the
  table and the circle to it.
- **Show only regions with data**, in the circle's ⋮ menu, then redraws the
  circle over those chromosomes alone.
- With no event chosen, selecting a row or chord of an event dims every chord
  outside it.

The dropdown leaves out a value whose records describe one junction, such as the
`EVENT` GRIDSS gives each pair of breakends.

JBrowse does not compute the grouping, so a caller that files it under another
key needs the key renamed before import.
[Severus](https://github.com/KolmogorovLab/Severus) writes `CLUSTERID`, and
`MATE_ID` where the specification has `MATEID`:

```bash
gzip -dc severus_somatic.vcf.gz |
  sed -e 's/^##INFO=<ID=CLUSTERID,/##INFO=<ID=EVENT,/' \
      -e 's/^##INFO=<ID=MATE_ID,/##INFO=<ID=MATEID,/' \
      -e 's/;CLUSTERID=/;EVENT=/' -e 's/;MATE_ID=/;MATEID=/' |
  bgzip > severus_somatic.event.vcf.gz
```

## Opening a call's breakends

1. Click a chord, or choose **Show both breakends** from the triangle dropdown
   of a row that names another end (a breakend, a symbolic SV, a BEDPE or fusion
   row).
2. Pick
   [one row or stacked panels](/docs/user_guides/sv_visualization#one-row-or-stacked-panels)
   and click **Open**.
3. Add alignment tracks from the new view's track selector. The arcs connecting
   split reads appear by themselves.

The next row or chord opens in the same view and keeps those tracks.

- **Link each read's pieces and mates** acts on the tracks open when you launch,
  so a track added afterwards is linked from the next launch on.
- **Open every locus of** an event is offered for a record filed under one. It
  opens a window per locus the event touches, in genome order, and breakends
  closer together than the window size share one.
- To start every opened view with the reads already in it, list their trackIds
  under [`drilldownTracks`](/docs/urlparams#sv-inspector) in the session or
  link.

## See also

- [](/docs/user_guides/circular_view)
- [](/docs/user_guides/spreadsheet_view)
- [Structural variant visualization](/docs/user_guides/sv_visualization)
- [Cancer SVs (C-GIAB) tutorial](/docs/tutorials/sv_visualization_cgiab)
- [](/docs/tutorials/k562_fusions)
- [Multi-sample SVs (1000 Genomes) tutorial](/docs/tutorials/sv_multisamples)
