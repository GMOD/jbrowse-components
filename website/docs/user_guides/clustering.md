---
title: Clustering rows
description:
  Reorder a multi-row track's rows by similarity, read the dendrogram, and
  filter to a subtree
guide_category: Analysis
search_tags: tree newick heatmap
---

Several track types stack one row per sample, and each can reorder those rows by
similarity, drawing a dendrogram beside them. The **Clustering** submenu in the
track menu is the same on all of them; only the item that runs it differs,
naming what is being clustered.

| Track type                                                    | Runs it with                  | Clusters on                        |
| ------------------------------------------------------------- | ----------------------------- | ---------------------------------- |
| [Multi-sample variant](/docs/user_guides/multivariant_track)  | Cluster rows by genotype...   | per-sample genotypes               |
| [Quantitative](/docs/user_guides/quantitative_track)          | Cluster rows by score...      | each source's signal profile       |
| [Multi-row feature](/docs/user_guides/multirow_feature_track) | Cluster rows by similarity... | a feature attribute per bin        |
| [Multiple alignment](/docs/user_guides/maf_track)             | Cluster rows by identity...   | identity to the reference, per bin |

What you need: an open track of one of these types. The video's is a
multi-sample variant track, which you can make from an indexed VCF with a
genotype column per sample.

<Video src="/media/pangenome/hprc_cluster_callset.mp4" caption="Cluster rows by genotype on a multi-sample variant track, which reorders the rows and draws a dendrogram." />

Clustering reads **only the region currently in view**, so a clustered painting
is genome-wide relatedness only when the view is the whole genome. After a run,
the **Clustering** submenu names the region and filters the tree came from, as
in "Clustered on ctgA:1,001..2,000". The track itself does not show it, and the
tree stays when you navigate away.

Hierarchical clustering returns a fully resolved tree for any input, including
one with no structure in it, so a grouping found by re-running across loci until
the rows separate is a hypothesis to check on independent data.

## What the dendrogram measures

The dendrogram summarizes similarity over the visible window, and is not a
phylogeny:

- **No model:** no evolutionary model is fitted, and branch lengths are merge
  distances
- **No support values:** a crisply drawn group is not a well-supported one
- **A real phylogeny:** a [](/docs/user_guides/maf_track) draws one, read from
  an `.nh` file, and its **Clustering** submenu then names no region

On genotype data, a window past the first recombination breakpoint averages over
segments with different histories. To follow one shared haplotype instead,
right-click a variant on a multi-sample variant track and choose **Sort rows by
genotype here**. Rows are ordered by their allele at that variant, then by how
far they agree outward, so the shared block is a solid rectangle that breaks up
where recombination ends it.

## Running a clustering

Every display opens the same dialog. **Run clustering** runs hierarchical
clustering with average linkage (UPGMA) on your own computer, over the rows and
window on screen, then reorders the rows and draws the dendrogram.

To use an order or a tree from another program, put it in the display's
[`rows` setting](#encoding-a-clustering-result-in-a-session-url). To have a link
or session run the clustering itself, see
[Running a clustering from a session](#running-a-clustering-from-a-session).

The multi-row feature display clusters on what colors its blocks, binned across
the window:

- a numeric field is averaged per bin, and rows with similar values sort closer
  together
- any other field, or each feature's own color, is compared bin by bin as a
  category, up to 64 distinct values; with more, only which bins each row covers
  counts
- with one color for everything, only which bins each row covers counts

### Describing it in a methods section

Rows are compared by the Euclidean distance between their values over the
window, then joined by average linkage. The values depend on the track:

| Track type           | Values compared                                                                                                               | Missing data                                                                       |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Multi-sample variant | each ALT allele's share of the sample's called alleles, scaled 0 to 2, or with a row per haplotype, whether it carries an ALT | a no-call, or with a row per haplotype an unphased genotype, takes the site's mean |
| Quantitative         | the mean score in each bin, on the log scale where the axis is log                                                            | an empty bin takes the other rows' mean                                            |
| Multiple alignment   | the share of each bin's aligned reference bases that the species matches                                                      | where a species does not align counts as 0                                         |
| Multi-row feature    | the color field in each bin, or past 64 categories whether the row covers it                                                  | an empty bin counts as 0, or as a category of its own                              |

Give the region as well, which the **Clustering** submenu names.

On quantitative and multi-row feature tracks, the region is split into about one
bin per pixel of the view's width by default. A wider or narrower browser window
can then order similar rows differently, so to show someone the same order,
share the finished result instead of asking them to run it again.

## Reading and using the dendrogram

<Figure src="/img/clustering/kept_rows.png" caption="A 1000 Genomes track across LCT, one row per haplotype, narrowed to a few samples and clustered: the dendrogram beside their rows, and the chip counting the rows shown." />

- **Show → Show tree** toggles the dendrogram, and is in the menu once there is
  a tree. The row labels have a separate toggle.
- **Show → Show tree branch lengths** draws the tree with branch lengths, so the
  horizontal extent of each branch reflects distance.
- Click any internal node and pick **Show only subtree** to filter the track
  down to it; **Show → Show all rows** in the track menu, or the chip above the
  rows, shows every row again.
- On a track banded by `facet`, clustering runs within each band and draws a
  dendrogram per band, all on one depth scale. A tree run before the bands were
  set draws only in the bands that match one of its clades. A chip counts the
  bands left without one until clustering runs again.
- Reordering the rows by hand drops a clustering run's tree, and the message
  that says so has an **Undo**. **Reset row order** in the track menu undoes the
  clustering itself.
- A tree your config supplies stays: it turns to follow the new order, or hides
  while the order splits one of its clades.

## Running a clustering from a session

`clusterRegion` on a track entry runs the clustering once when the track opens,
with no dialog. It names the region to compare, which can be narrower than the
one shown:

```json
{
  "trackId": "my_vcf",
  "clusterRegion": "chr2:135,787,850-135,876,467"
}
```

To compare the region in view, write `"runClustering": true` instead. Once the
run finishes, the key is cleared and the order and tree are saved in `rows`.

A screenshot or [`jb2export`](/docs/jbrowse-img) image waits for the run, and on
`jb2export` the same key goes after the file, as in
`clusterRegion=chr2:135,787,850-135,876,467`.

On a `MultiQuantitativeTrack` each source has its own row by default. If you
have set `rows` to overlay them, set it back to `"source"` first, since an
overlay has no rows to draw a tree beside.

## Encoding a clustering result in a session URL

A shared link or session can hold a finished clustering, in the display's `rows`
setting.

On a quantitative track the order, tree and focus are the display's
[`rows`](/docs/config/linearwiggledisplay/#slot-rows) setting, written on the
track entry the way
[URL parameters → advanced track configuration](/docs/urlparams#advanced-track-configuration)
describes. Members you leave out keep their values:

```json
{
  "trackId": "my_multiwig",
  "rows": {
    "field": "source",
    "sort": ["s2", "s1", "s3"],
    "tree": "((s2,s1),s3);"
  }
}
```

Two more members pick which rows show:

- **`kept`** opens on one clade, by row name. A `kept` naming no current row
  shows none, and the track's notice lists the names it missed
- **`filter`** keeps rows by an attribute instead, a samples file's column or a
  subtrack's `group`:
  `"filter": [{ "field": "population", "oneOf": ["EUR", "AFR"] }]`

On a multi-sample variant track the rows are the samples, so its
[`rows`](/docs/config/rowarrangement) takes the same members with no `field`. In
phased mode the names are haplotypes, `"<sample> HP<n>"`:

```json
{
  "trackId": "my_vcf",
  "rows": {
    "sort": ["HG002", "HG001", "HG003"],
    "tree": "((HG002,HG001),HG003);"
  }
}
```

A multi-row feature track's `rows` names its partition `field` beside the same
members, `{ "field": "sample", "sort": [...], "tree": "..." }`. A MAF track's
rows are its species, so its `rows` takes the variant display's members, and a
`tree` there replaces the adapter's guide tree.

A `tree` can name more samples than the file holds: a leaf with no row is left
out of the picture, so one tree serves a whole panel and any subset of it.

The per-display field references are [](/docs/models/linearvariantdisplay) and
[](/docs/config/linearwiggledisplay).

## See also

- [](/docs/user_guides/multivariant_track)
- [](/docs/user_guides/quantitative_track)
- [](/docs/user_guides/multirow_feature_track)
- [](/docs/user_guides/maf_track)
