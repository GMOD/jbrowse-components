---
id: trackcolorsmixin
title: TrackColorsMixin
description: "The color-by state shared by every view that can draw more than one synteny track at once: the view-wide color object and the palette that tells overlaid tracks apart."
sidebar_label: Mixin -> TrackColorsMixin
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/synteny-core/src/TrackColorsMixin.ts).

The color-by state shared by every view that can draw more than one synteny
track at once: the view-wide color object and the palette that tells overlaid tracks
apart.

A view supplies only `colorableTrackConfigs` — the dotplot walks its flat
`tracks`, a linear synteny view flattens `levels`. Everything downstream of
that list (palette assignment, mode resolution, legend rows) is identical, so
it lives here rather than being copied into both models.

Each section ends with the members a composed model contributes, linked to the page that documents them.

## Properties

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="property-encoding">**encoding**</span><br><code><a href="../../config/syntenyencoding">SyntenyEncodingConfig</a></code> · default <code>{}</code> | The channels every track in the view paints with, a [](/docs/config/syntenyencoding) object. Its `color` is a [](/docs/config/syntenycolor) channel: `"strand"`, `"query"`, `"reference"`, `"track"`, a measurement (`identity`, `mapq`, `dnds`) or a column the tracks declare, with `scale.domain` ordering a text column's labels, `scale.range` coloring them and `scale.names` naming them in the key, `scale.range` or `scale.scheme`, `scale.reverse` and pinned ends reshaping a ramp, `scale.type: 'threshold'` binning a number at `scale.domain`'s cuts, and `scale.type: 'ordinal'` painting a column's numbers one color each; `{ value }` paints every alignment. Unset, the view's default paints: `query` on the circular view, the default scheme elsewhere. Its `opacity` is a [](/docs/config/syntenyopacity) channel. |
| <span id="property-trackcolors">**trackColors**</span><br><code>Map&lt;string, string&gt;</code> | trackId -> explicit color under `encoding.color: 'track'`. Absent means the track takes an automatic slot from the palette. |

<details class="inherited-members" data-pagefind-ignore>
<summary>2 inherited properties from 2 models</summary>

From [ParkedColorMixin](../parkedcolormixin): <span id="property-parkedcolors">[`parkedColors`](../parkedcolormixin#property-parkedcolors)</span>

From [SyntenyFilterMixin](../syntenyfiltermixin): <span id="property-filter">[`filter`](../syntenyfiltermixin#property-filter)</span>

</details>

## Volatiles

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="volatile-seenattributeranges">**seenAttributeRanges**</span><br><code>Record&lt;string, AttributeRange&gt;</code> | The widest span each numeric channel has been seen to cover, over every fetch this view has taken — what keeps a column's ramp from re-scaling under a pan. Widened by `observeAttributeRanges`, dropped by `resetAttributeRanges`, read through `attributeRanges`, which is where the reasoning is. |

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-colorsetting">**colorSetting**</span><br><code>SyntenyColorSnapshot</code> | `encoding.color` as its snapshot holds it, with the view's default field where it names neither a field nor a constant. |
| <span id="getter-impliedcolorfield">**impliedColorField**</span><br><code>string &#124; undefined</code> | The field the view paints while `encoding.color` names neither a field nor a constant, undefined for its default scheme. |
| <span id="getter-colorpaint">**colorPaint**</span><br><code>SyntenyColorPaint</code> | What `encoding.color.scale` declares over a field's own scale: its `type`, `domain`, `range` or `scheme` for its colors, `reverse`, and a ramp's pinned ends and middle. Read from these slots alone, so a key-only edit repaints nothing. |
| <span id="getter-colorvalue">**colorValue**</span><br><code>string &#124; undefined</code> | `encoding.color.value`: the color every alignment paints under the default mode in place of the view's own scheme, or undefined for that scheme. |
| <span id="getter-colordomain">**colorDomain**</span><br><code>readonly string[]</code> | `encoding.color.scale.domain`, the order a text column's labels take. Read from that slot alone, so a key-only edit (`legend.title`, `scale.names`) recolors nothing. |
| <span id="getter-colorrange">**colorRange**</span><br><code>readonly string[]</code> | The colors a text column's labels take in domain order: `encoding.color.scale.range`, else its `scheme` sampled once per domain value |
| <span id="getter-colorableattributes">**colorableAttributes**</span><br><code>string[]</code> | Distinct numeric columns across the overlaid tracks, in first-seen order — two tracks declaring `dn` offer one `dn` mode, not two. |
| <span id="getter-attributeranges">**attributeRanges**</span><br><code>Record&lt;string, AttributeRange&gt;</code> | The span each numeric channel covers: unioned over the loaded displays, and over every fetch this view has already taken (`seenAttributeRanges`). A column has no declared domain, so this is what its ramp scales to, what the legend labels it with, and — since it is the one domain — what the two cannot disagree about.<br><br>The domain is monotonic. A fetch's payload reports the span of the slice it holds, and that slice is the snapped window: painting straight off it re-maps every feature onto the ramp each time a pan rolls the window over, so a ribbon in the middle of the ramp turns into one at the bottom while the reader is scrolling and its value has not changed. A domain that only ever widens stays accurate for what the reader is looking at (the legend prints the actual numbers) and settles instead of oscillating.<br><br>The domain is monotonic only until a mode is picked, which is the way back: one window holding an outlier would otherwise compress the ramp for the rest of the session, and the union above is over the loaded spans, so `resetAttributeRanges` rescales to what is on screen there and then.<br><br>View-wide rather than per display because the floating legend is one box for the whole view: two displays scaling the same ramp from different spans would make that legend wrong for one of them. |
| <span id="getter-colorabletracks">**colorableTracks**</span><br><code>ColorableTrack[]</code> | `colorableTrackConfigs` paired with whatever color the user pinned. This is the single definition of "the tracks that get colors" — the palette, the legend and the palette menu all read it, so they cannot disagree about which tracks are in play. |
| <span id="getter-trackcolorassignments">**trackColorAssignments**</span><br><code>Map&lt;string, string&gt;</code> | trackId -> the color it draws in under `encoding.color: 'track'`. Assigned across the whole view rather than per display, so an automatic slot can't duplicate a color pinned on a sibling. |
| <span id="getter-colorfield">**colorField**</span><br><code>string &#124; undefined</code> | The field `encoding.color` paints by, undefined for the default color. |
| <span id="getter-pickedout">**pickedOut**</span><br><code>readonly string[]</code> | The sequences picked out: in color while every other alignment goes grey and draws beneath. `encoding.color.scale.domain` on a chromosome field, while `scale.unknown` says what the rest paint. |
| <span id="getter-pickedfield">**pickedField**</span><br><code>string &#124; undefined</code> | `colorField` as the menus name a genome by it: `reference` is the query side wherever there is no stack to share one |
| <span id="getter-hideunlabelled">**hideUnlabelled**</span><br><code>boolean</code> | Whether the filter drops the alignments with no value for the field the view paints by, the "Hide unlabelled rows" box. |
| <span id="getter-haslegendkey">**hasLegendKey**</span><br><code>boolean</code> | Whether the mode has a key worth a box: a track palette, strand with the indel wedges it recolors, a ramp, or a reader-named column. |
| <span id="getter-pickedoutchips">**pickedOutChips**</span><br><code>{ refName: string; color?: string; }[]</code> | Each picked sequence with the color its alignments draw in, which the corner of the picture names, and no color where the tracks join more genomes than one field tells apart |
| <span id="getter-colorlegendchips">**colorLegendChips**</span><br><code>ColorChip[]</code> | Legend rows naming the overlaid tracks — one per track with its palette color, however many levels it is on, and only under `encoding.color: 'track'`, since every other mode has a fixed legend. |
| <span id="getter-colorscales">**colorScales**</span><br><code>ColorScale[]</code> | The active mode's key, or none for a mode without one. View-wide rather than per display because the key is one box for the whole view, and the ramp domain it labels is the view's. |

<details class="inherited-members" data-pagefind-ignore>
<summary>4 inherited getters from 2 models</summary>

From [ParkedColorMixin](../parkedcolormixin): <span id="getter-parkedcolor">[`parkedColor`](../parkedcolormixin#getter-parkedcolor)</span>, <span id="getter-parkedidentity">[`parkedIdentity`](../parkedcolormixin#getter-parkedidentity)</span>

From [SyntenyFilterMixin](../syntenyfiltermixin): <span id="getter-predicates">[`predicates`](../syntenyfiltermixin#getter-predicates)</span>, <span id="getter-minlength">[`minLength`](../syntenyfiltermixin#getter-minlength)</span>

</details>

## Methods

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="method-colorabletrackconfigs">**colorableTrackConfigs**</span><br><code>() =&gt; { trackId: string; name: string; }[]</code> | The tracks that can take a palette slot, in paint order. Overridden by the composing view; a method rather than a getter because that is the form MST overrides cleanly. |
| <span id="method-colorableattributenames">**colorableAttributeNames**</span><br><code>() =&gt; string[]</code> | Columns the overlaid tracks declare (an ortholog table's `attributeColumns`), each of which the palette menu offers as a separate mode, less the reserved `color` column. Overridden by the composing view, which is the only thing that can reach the track configs.<br><br>From the config rather than from loaded data: the menu has to be right before the first fetch, and a track that declares a column with no values paints the default color anyway. |
| <span id="method-loadedattributeranges">**loadedAttributeRanges**</span><br><code>() =&gt; Record&lt;string, AttributeRange&gt;[]</code> | One entry per loaded display: the span each numeric channel actually covered in the data that display fetched. Overridden by the composing view, which is the only thing that can reach the displays.<br><br>From loaded data rather than from the config, unlike `colorableAttributeNames` — a column's observed span is not declared anywhere, so nothing before the first fetch can answer it. |
| <span id="method-legendalpha">**legendAlpha**</span><br><code>() =&gt; number</code> | Overridable hook: the alpha the key's chips are composited with. The ribbon views draw at a global alpha over the band's ground; a view that draws opaque leaves it. |
| <span id="method-legendcigarops">**legendCigarOps**</span><br><code>() =&gt; number &#124; undefined</code> | Overridable hook: the indel ops the key lists a chip for, so it names only what the eye can find. `undefined` is the static menu preview; the dotplot draws flat points and never a CIGAR op. |
| <span id="method-colorsurface">**colorSurface**</span><br><code>() =&gt; SyntenyColorSurface</code> | Overridable hook: what draws each alignment, a ribbon with match and indel blocks or one flat point (the dotplot). The key, the menu's help text and which fields key at all read it. |
| <span id="method-pickablegenomes">**pickableGenomes**</span><br><code>() =&gt; PickableGenome[]</code> | Overridable hook: the genomes whose sequences the menus pick out, each with the field that colors by it. None where no one field does. |
| <span id="method-offersreferencecolor">**offersReferenceColor**</span><br><code>() =&gt; boolean</code> | Overridable hook: whether the view has a shared reference for the `reference` field to anchor on. It needs a stack of two or more levels; below that it is query or target by another name. |
| <span id="method-trackcolorfor">**trackColorFor**</span><br><code>(trackId: string) =&gt; string</code> |  |

<details class="inherited-members" data-pagefind-ignore>
<summary>2 inherited methods from 2 models</summary>

From [ParkedColorMixin](../parkedcolormixin): <span id="method-parkedcolorof">[`parkedColorOf`](../parkedcolormixin#method-parkedcolorof)</span>

From [SyntenyFilterMixin](../syntenyfiltermixin): <span id="method-lowerbound">[`lowerBound`](../syntenyfiltermixin#method-lowerbound)</span>

</details>

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-observeattributeranges">**observeAttributeRanges**</span><br><code>(ranges: Record&lt;string, AttributeRange&gt;) =&gt; void</code> | Fold one fetch's observed attribute spans into the domain this view paints and labels its ramps with. Called by each display as its fetch lands, because the accumulation has to outlive the payload it came from: the previous window's span is gone from `loadedAttributeRanges` the moment the next one commits. |
| <span id="action-resetattributeranges">**resetAttributeRanges**</span><br><code>() =&gt; void</code> | Forget the accumulated domain, leaving `attributeRanges` reporting what the loaded fetches cover and nothing else.<br><br>The way back from a monotonic domain, and the only one: a single window holding an outlier widens the ramp for the rest of the session, and `attributeRanges` unions the loaded spans over this, so a reset rescales to what is on screen without waiting for a refetch. Picking a mode calls it: a reader picks the mode again when the ramp shows nothing useful. |
| <span id="action-sethideunlabelled">**setHideUnlabelled**</span><br><code>(value: boolean) =&gt; void</code> |  |
| <span id="action-setcolorfield">**setColorField**</span><br><code>(field: string &#124; undefined) =&gt; void</code> | Set the field the view paints by over `encoding.color`, undefined unsetting it for the view's default, and rescale the ramp, which is the only way back from a domain one outlying window widened. |
| <span id="action-togglepickedout">**togglePickedOut**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(field, refName) =&gt; void</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(field: "query" &#124; "reference" &#124; "target", refName: string) =&gt; void</code></pre></dialog></span> | Pick a sequence out, coloring by the field it is on, or put back one already picked. Picks are of one field: one on the other genome starts over. |
| <span id="action-movepickedout">**movePickedOut**</span><br><code>(field: "query" &#124; "reference" &#124; "target" &#124; undefined) =&gt; void</code> | Follow the picked genome to the field that colors by it now that the view's rows changed, or with undefined give the picks up |
| <span id="action-dropparkedpick">**dropParkedPick**</span><br><code>() =&gt; void</code> | Forget picks set aside under another color mode, which a change of rows would bring back on the wrong genome |
| <span id="action-clearpickedout">**clearPickedOut**</span><br><code>() =&gt; void</code> | Color every sequence again |
| <span id="action-setcolorvalue">**setColorValue**</span><br><code>(value: string &#124; undefined) =&gt; void</code> | Paint every alignment `value`, undefined returning to the view's default. |
| <span id="action-opensolidcolordialog">**openSolidColorDialog**</span><br><code>() =&gt; void</code> | The picker Color by's Solid color... opens. |
| <span id="action-setcolordomain">**setColorDomain**</span><br><code>(domain: string[]) =&gt; void</code> | Declare the order a text column's labels take. The labels listed lead, the rest follow sorted; an empty list gives back the order the fetches found them in. |
| <span id="action-settrackcolor">**setTrackColor**</span><br><code>(trackId: string, value: string &#124; undefined) =&gt; void</code> | Pin one track's color under `encoding.color: 'track'`, or release it back to an automatic palette slot. |
| <span id="action-cleartrackcolors">**clearTrackColors**</span><br><code>() =&gt; void</code> |  |

<details class="inherited-members" data-pagefind-ignore>
<summary>4 inherited actions from 2 models</summary>

From [ParkedColorMixin](../parkedcolormixin): <span id="action-parkcolor">[`parkColor`](../parkedcolormixin#action-parkcolor)</span>, <span id="action-unparkcolor">[`unparkColor`](../parkedcolormixin#action-unparkcolor)</span>

From [SyntenyFilterMixin](../syntenyfiltermixin): <span id="action-setfilter">[`setFilter`](../syntenyfiltermixin#action-setfilter)</span>, <span id="action-setlowerbound">[`setLowerBound`](../syntenyfiltermixin#action-setlowerbound)</span>

</details>
