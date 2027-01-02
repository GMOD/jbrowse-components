---
title: Basic usage
description:
  Open a genome, search for a gene, turn on tracks, add your own files, change
  how a track draws, and save or share the view
guide_category: General usage
search_tags:
  share save session screenshot export image svg png pdf print zoom add track
  bookmark filter
---

The steps below work the same in JBrowse Web and JBrowse Desktop, and start from
a running browser with a genome in it. To get that far, see the
[web](/docs/quickstart_web) or [desktop](/docs/quickstart_desktop) quick start.

## Open a genome

Choose **Add → Linear genome view**, pick the genome, type a place and click
**Open**. **Show whole genome** opens every chromosome side by side.

<Figure caption="The controls of a linear genome view." src="/img/lgv_usage_guide.png" />

## Move around

| To             | Do this                                                                        |
| -------------- | ------------------------------------------------------------------------------ |
| Pan            | Drag the tracks sideways, or press `Ctrl`/`Cmd` + `←` / `→`                    |
| Zoom           | `Ctrl` + mouse wheel, pinch on a trackpad, or press `Ctrl`/`Cmd` + `↑` / `↓`   |
| Zoom to a span | Drag along the scale bar, or `Shift` + drag over the tracks                    |
| Jump           | Click or drag on the overview bar, the strip at the top of the view            |
| Line things up | Hold `Shift` over the tracks for a vertical guide with the coordinate under it |

With more than one view open, the keys act on the view you last clicked.

**Zoom on scroll** in the view header makes the mouse wheel zoom without `Ctrl`.
To scroll the page while it is on, put the pointer on the view header.

<Figure caption="The Zoom on scroll checkbox in the view header." src="/img/scroll_zoom_toggle.png" />

### Using the location search box

Type a gene name or a place in the box at the top of the view:

| Type                                        | To get                                                              |
| ------------------------------------------- | ------------------------------------------------------------------- |
| `BRCA1`                                     | A gene or other named feature                                       |
| `chr1:1-100`, `chr1:1..100` or `chr1 1 100` | A range                                                             |
| `chr1:34M-35M` or `chr1:162.10-162.32 Mb`   | A range in kb, Mb or Gb; a unit written once at the end covers both |
| `chr1:1-100 chr2:1-100`                     | Several ranges side by side                                         |
| `BRCA1 TP53 chr1:1-100`                     | Several genes side by side, mixed with ranges if you like           |
| `chr1:1-100[rev]`                           | The range drawn right to left                                       |
| `chrUn*`                                    | Every sequence whose name matches, side by side                     |
| `{hg19}chr1:1-100`                          | A range on a named assembly                                         |

<Figure caption="Matches listed while a gene name is typed." src="/img/searching_lgv.png" />

- **A view of many regions is summed up**, as `Whole genome` or
  `9 pieces of 10:87,863,525..87,972,030`, where the exact locations do not fit
  the box. Click it to see and edit them.
- **Names need a text index.** On a site, whoever runs it
  [builds one](/docs/config_guides/text_searching). In JBrowse Desktop you
  [index a track](/docs/user_guides/desktop#search-a-tracks-names).
- **In a list of genes, each name must match exactly.** If one does not, JBrowse
  searches for the whole text as a phrase, so `breast cancer` finds genes
  described that way. If the phrase finds nothing either, the names that did
  match open and a warning lists the rest.
- **The gene you pick is boxed** at the top of its track, which opens if it was
  off. The **Clear feature highlights** button beside the search box removes the
  box.

<Figure caption="A gene picked from the search results, boxed at the top of its track." src="/img/search_feature_highlight.png" />

### Rubberband selection

Drag along the scale bar to select a span and open a menu on it.

<Figure caption="A span selected on the scale bar, and the menu it opens." src="/img/rubberband.png" />

- **Highlight region** marks the span with a colored band
  ([](/docs/user_guides/highlights)).
- **Launch → Linear genome view** opens the span in a second view with the same
  tracks.
- **Launch** also holds a
  [synteny view](/docs/user_guides/linear_synteny_view#from-a-locus-you-are-already-looking-at)
  when the session has an alignment of this genome to another, and the
  [consensus sequence](/docs/user_guides/consensus_sequence) when an alignments
  track is open.

Click the scale bar without dragging to center on one base, zoom to it or copy
its coordinate.

In a [synteny](/docs/user_guides/linear_synteny_view) or
[breakpoint split](/docs/user_guides/sv_visualization#breakpoint-split-view)
view, one scale bar covers every row: **Zoom to region(s)** zooms them all, and
the entry for each row opens the menu above for that row.

## Turn on tracks

Open the track selector with the button at the top left of the view, and tick a
track to show it.

<Figure caption="The Open track selector button, and the list of tracks it opens." src="/img/quickstart/track_selector.png" />

### Filtering tracks

**Filter tracks** keeps the tracks whose name, category, description or metadata
contain every word you type, in any order:

- `thp1` also finds "THP-1".
- `"quoted words"` must appear together.
- `-mm10` drops the tracks that contain `mm10`.

The chips under the box keep the tracks with one value of a field, such as the
kind of data.

### Favorite and recently used tracks

Choose **Add to favorites** in a track's menu in the selector. The star button
then lists your favorites, the clock button beside it the tracks you opened
recently, and the ☰ menu clears either list.

<Figure caption="A track added to the favorites from its menu (top), and the favorites list (bottom)." src="/img/favorite_tracks.png" />

### Track table

The table button lists the tracks with a sortable column per field. The filter
and chips keep working in it.

<Figure caption="Available tracks as a tree (left) and as a table (right)." src="/img/track_selector/tree_table_toggle.png" />

- **Turn on every match:** once a filter narrows the table, tick the box in its
  header.
- **Select several:** `Ctrl`/`Cmd` + click track names, or choose **Add matching
  tracks to selection** in the ☰ menu, for example to combine them into one
  multi-row track.
- **Columns:** **Manage columns** in the ☰ menu picks them, and the button
  beside the table button slides the table out over the view.

A track gets extra columns from the `metadata` in its config
([](/docs/config_guides/track_selector)).

<Figure caption="The table slid out over the genome view." src="/img/track_selector/table_wide.png" />

## Opening tracks

To add a file of your own, choose **File → Open track...**, or **Add track...**
in the track selector's ☰ menu. Give it a web address or a file from your
computer, check the name and type JBrowse filled in, and click **Add**.

If you already have a track's JSON, choose **Add track from pasted JSON** at the
top of the form: **Submit** lists any misspelled setting or unknown type before
it adds the track.

<Video src="/media/ui/open_track_url.mp4" caption="A bigWig opened by URL: the File menu item, the URL typed into the form, and the track drawing." />

Some formats need an index file beside the data:

| File                                         | Index                                                    |
| -------------------------------------------- | -------------------------------------------------------- |
| BAM                                          | `.bai` or `.csi`                                         |
| CRAM                                         | `.crai`                                                  |
| BCF                                          | `.csi`                                                   |
| VCF, GFF3, GTF or BED, compressed with bgzip | `.tbi` or `.csi`                                         |
| VCF, GFF3, GTF or BED, uncompressed          | None, but JBrowse reads the whole file, so keep it small |
| bigWig, bigBed, GenBank                      | None                                                     |

For a file on the web, JBrowse looks for the index under the usual name
(`file.bam.bai`). JBrowse Web cannot look beside a file on your computer, so
choose its index too. A whole track hub opens as a
[connection](/docs/user_guides/connections) instead.

### Opening local files

JBrowse Web reads a file from your computer inside the browser and uploads
nothing. What happens after you reload the page depends on the browser:

- **Chrome and Edge:** click **Restore access** in the banner, and the tracks
  come back.
- **Other browsers, such as Firefox:** click **Choose the file again...** on the
  track.

Someone you send a share link to sees those tracks empty.
[](/docs/user_guides/desktop) has none of these limits, since it stores the path
of each file.

### Adding many tracks at once

Drop the files onto the view, with their indexes. To paste a list of web
addresses, click **Add multiple tracks at once** in the form. JBrowse pairs each
index with its data file, and lists the tracks so you can rename or remove one
before adding them.

<Video src="/media/ui/bulk_add_tracks.mp4" caption="Four URLs pasted in one box, and the table pairing each index with its data file." />

A genome file dropped on the session, such as a FASTA, opens the form that adds
a genome.

### File format support

<!-- BEGIN GENERATED FILE_FORMAT_LIST -->

- **Sequence** - Bgzipped FASTA, chrom.sizes, GenBank, Indexed FASTA, Plain
  FASTA, UCSC 2bit
- **Alignments** - BAM, CRAM, Htsget BAM, SAM
- **Genes and features** - BED, BigBed, GenBank, GFF3, GTF
- **Quantitative signal** - BedGraph, BigWig
- **Variants** - BCF, BEDPE, Split VCF, STAR-Fusion, VCF
- **Synteny** - BLAST tabular, Chain, Delta, Indexed PAF, MashMap, MCScan
  anchors, MCScan blocks, MCScan simple anchors, PAF
- **Multiple alignment** - BigMaf, Indexed MAF, MAF, TAF
- **Hi-C** - .hic contact matrix
- **GWAS and LD** - GWAS results, PLINK LD

<!-- END GENERATED FILE_FORMAT_LIST -->

[](/docs/config_guides/file_types) gives the track type for each, and
[plugins](/docs/user_guides/plugin_store) add more. To add tracks for every
visitor to a site you run, use the
[command line](/docs/quickstart_web/#adding-tracks) or the
[admin server](/docs/quickstart_adminserver).

## Change how a track looks

### Track menu

The **⋮** button on a track's label opens the track menu. Its color, sort,
filter and group entries depend on the type of track, and the guide for each
type describes them. **Display types** switches to another way of drawing the
same data, where the track has one.

<Figure caption="The track menu, opened from the track's label. The track selector has a shorter one for each track." src="/img/track_menu.png" />

### Arranging tracks

- **Reorder:** drag the six-dot handle on a track's label.
- **Resize one track:** drag the thin handle under it. Double-click the handle
  to grow a track that scrolls until all of it shows.
- **Resize them all:** drag the grey bar under the last track, or double-click
  it to fit the tracks to the window.
- **Move the labels:** choose **Track labels** in the view's ☰ menu.

<Figure caption="The Track labels submenu: overlapping the data, offset above it, or hidden." src="/img/tracklabels.png" />

### Editing track settings {#editing-track-configs}

**Track actions → Settings** in the track menu edits a track's name,
description, category and files. **More settings** has the rest, and ends in
**Edit as JSON...**.

<Figure caption="Track actions → Settings in the track menu (top), and the panel it opens (bottom)." src="/img/edit_track_settings.png" />

- A new file waits for **Apply**, so a data file and its index change together.
- Color, grouping and filters are under **Advanced → Edit plot...** instead
  ([](/docs/user_guides/edit_plot)).
- **Track actions → Reset track settings** undoes every edit.

Your edits stay in your session. On an admin server, **Admin → Save track
settings to config** makes them the default for every visitor. Elsewhere, see
[](/docs/config_guides/tracks#keep-a-change-made-in-the-track-menu).

## Feature details

Click a gene, read or variant to see everything its file says about it. The
**Attributes** section holds the file's own fields: GFF3 attributes, extra BED
columns or VCF INFO keys.

<Figure caption="An mRNA clicked, and its details with the protein sequence shown." src="/img/feature_detail_protein.png" />

- A web address in a field becomes a link, and HTML in a field is rendered.
- A gene or transcript also shows its DNA, cDNA or protein sequence
  ([](/docs/user_guides/feature_sequence)).
- A table, such as a VCF's samples, has a search box that takes the same words
  as [the track filter](#filtering-tracks).
- To add, rename or hide fields, see
  [](/docs/config_guides/customizing_feature_details).

### About track dialog

**About track** in the track menu shows where the data comes from.

<Figure caption="The About track dialog, with the address of the file." src="/img/about_track.png"/>

On the reference sequence track, **Show ref name aliases** lists the other names
of each chromosome, for a file that says `1` where the genome says `chr1`.

## Undo and redo

Press `Ctrl`/`Cmd` + `Z` to undo and `Ctrl`/`Cmd` + `Shift` + `Z` or `Ctrl` +
`Y` to redo, or use the **Tools** menu. Undo also brings back a view you closed.

## Save and share your work

JBrowse Web saves your session in the browser as you go:

- **File → Recent sessions...** lists the earlier sessions you had with the same
  config. The browser keeps the 100 newest, plus any you star.
- **File → Export session** writes a copy to a file, which outlives clearing the
  browser's data. Drop the file on JBrowse Web to open it.

### Sharing sessions

Click **Share** in the menu bar and send the link it makes. The link in the
address bar does not work for anyone else.

<Figure caption="The session share dialog." src="/img/share_button.png" />

- The link holds your views, tracks and settings, including tracks you added by
  URL.
- The session behind a short link is encrypted and stored on a server. For a
  link that stores nothing, choose **Long link** in the gear menu.

JBrowse Desktop keeps sessions as files instead
([](/docs/user_guides/desktop#save-and-reopen-sessions)).

### Saving a picture

**Export image...** in the view's ☰ menu saves the view as SVG or PNG, or as an
[R script](/docs/user_guides/r_export).

## More view controls

- **Flip the view:** choose **Horizontally flip** in the view's ☰ menu, for a
  gene that reads right to left.
- **Edit the regions on screen:** click a chromosome name on the scale bar to
  show it alone, or to reverse, move or remove it.
- **Arrange several views:** **Copy or move view** in the ☰ menu moves a view
  up or down, to a new tab, or beside another.
- **Hide the ideogram:** untick **Show → Show ideogram** in the ☰ menu. The
  entry appears while the view covers a whole chromosome of a genome with
  [cytobands](/docs/config_guides/assemblies#configuring-cytoband-ideograms).
- **Move the side panel:** the **⋮** at its top right puts it on the left or
  right.

<Figure caption="A view before and after Horizontally flip. The arrows in the overview bar point the way the view reads." src="/img/horizontally_flip.png" links="Normal orientation=horizontally_flip_before,Flipped=horizontally_flip_after" />

## See also

- [](/docs/user_guides/connections)
- [](/docs/user_guides/highlights)
- [](/docs/user_guides/edit_plot)
- [](/docs/config_guides/file_types)
- [](/docs/config_guides/deploying)
