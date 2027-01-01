---
id: multiwaylanetrack
title: MultiWayLaneTrack
description: "A strip drawn in every lane through that lane's own frame, from each genome's own track or computed from its sequence, on one value scale shared by every lane."
sidebar_label: Display setting -> MultiWayLaneTrack
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `linear-comparative-view` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/linear-comparative-view/src/MultiWaySyntenyDisplay/laneTrackConfigSchema.ts).

A strip drawn in every lane through that lane's own frame, from each
genome's own track or computed from its sequence, on one value scale
shared by every lane. Its marks are the mark display's: `bar`, `line`,
`point`, `rule`, and `rect`, which with no `y` fills the strip, and stacks
overlapping features in rows after a `pileup` step. A `text` or `link` mark
is not drawn, and the track's notices say so. A mark naming no color is
grey.

## Example usage

GC percent as bars, computed from each lane's own sequence, so a hub
star's lanes on genomes the session lacks draw it too:

```js
{
  type: 'MultiWaySyntenyDisplay',
  displayId: 'hg38_liftOver_multiway-MultiWaySyntenyDisplay',
  laneTracks: [
    {
      name: 'GC',
      fromSequence: { type: 'GCContentAdapter', window: 1000 },
      marks: [{ mark: 'bar', encoding: { y: 'score' } }],
    },
  ],
}
```

Each genome's RepeatMasker intervals as a band colored by repeat class,
from a track per genome with the trackId `<genome>-rmsk`:

```js
{
  type: 'MultiWaySyntenyDisplay',
  displayId: 'hg38_liftOver_multiway-MultiWaySyntenyDisplay',
  laneTracks: [
    {
      name: 'Repeats',
      tracks: ['{assembly}-rmsk'],
      height: 12,
      marks: [{ mark: 'rect', encoding: { color: { field: 'repClass' } } }],
    },
  ],
}
```

Methylation as a line on a fixed 0 to 1 scale, so every lane and every
locus reads alike:

```js
{
  type: 'MultiWaySyntenyDisplay',
  displayId: 'hg38_liftOver_multiway-MultiWaySyntenyDisplay',
  laneTracks: [
    {
      name: 'CpG methylation',
      tracks: ['{assembly}-methylation'],
      encoding: { y: { scale: { domainMin: 0, domainMax: 1 } } },
      marks: [{ mark: 'line', encoding: { y: 'score' } }],
    },
  ],
}
```

## Related links

- **Used by:** [MultiWaySyntenyDisplay](../multiwaysyntenydisplay), as `laneTracks`

## Config slots

Slot types (`fileLocation`, `frozen`, ...) are explained in the [config slot types reference](/docs/config_guides/slot_types).

<!-- prettier-ignore -->
| Slot | Description |
| --- | --- |
| <span id="slot-name">**name**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | what the key row above the lanes calls the strip, beside the range its values draw over |
| <span id="slot-tracks">**tracks**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) = <code>[]</code> | the trackIds the lanes draw the entry from, matched to a lane by the track's assembly. An entry spelling `{assembly}`, such as `{assembly}-gc5Base`, names in each lane the track whose id has that lane's genome, or any of its aliases, written there. Plain ids outrank `{assembly}` entries, and an earlier entry outranks a later one. A lane no entry names says in its band that it has no track. One track serves every lane whose genome its `assemblyNames` lists: a feature draws in each lane whose contig answers to its `refName`, so genomes sharing contig names, such as `chr1`, need a file each |
| <span id="slot-fromsequence">**fromSequence**</span><br>[`maybeFrozen`](/docs/config_guides/slot_types#the-maybe-types) | an adapter computing its features from the sequence alone, such as `{ type: 'GCContentAdapter' }` or `MotifListAdapter`, which each lane that `tracks` names nothing for reads through that lane's own genome. Any other adapter reads one file at every lane's coordinates, so no lane reads it and the display's notices say so |
| <span id="slot-height">**height**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>24</code> | px of band the entry takes in each lane |
| <span id="slot-encoding">**encoding**</span><br>[MultiWayLaneTrackEncoding](../multiwaylanetrackencoding) | `y.scale`, the scale every lane's strip shares, a [MultiWayLaneTrackEncoding](../multiwaylanetrackencoding). |
| <span id="slot-origin">**origin**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>0</code> | The value bars grow from and a line drops to across a gap, as the mark display's `origin`; the scale reaches it whenever a bar draws, unless a log scale cannot. |
| <span id="slot-marks">**marks**</span><br>[list of Mark entries](../linearmarkdisplay#slot-marksencodingshapevalue) | The mark display's marks, drawn in each lane's strip; a mean such as a bigWig's `score` compares across lanes, where a `count` or `sum` reads denser on a zoomed-out lane. A mark's `minBpPerPx` and `maxBpPerPx` gate it at each lane's own zoom. |
| <span id="slot-fetchsizelimit">**fetchSizeLimit**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>6000000</code> | bytes the entry may fetch for one lane, or one displayed region of the anchor's, before the strip says how much it asked for instead of drawing. A strip reads up to four screens, and `fromSequence` counts a byte per base, so its strips draw about 2 Mb of a lane. A limit written here wins over one written on the adapter<br>_advanced_ |
| <span id="slot-forceload">**forceLoad**</span><br>[`boolean`](/docs/config_guides/slot_types#boolean) = <code>false</code> | Declarative equivalent of the "Force load" button on the "too much data" banner: when true the display always renders, however large the region or dense the features. Off by default (the gate guards against huge downloads). Set it on a view with no user interaction, such as an embedded or notebook view or a screenshot, where the region is known and should draw without a click.<br>_advanced_ |
