---
id: multiwaylanetrack
title: MultiWayLaneTrack
description: "A strip drawn in every lane through that lane's own frame, from each genome's own track or computed from its sequence, on one value scale shared by every lane."
sidebar_label: Display setting -> MultiWayLaneTrack
---

Auto-generated from the config schema in the source. See the [config guide](/docs/config_guide) for concepts. Provided by the `linear-comparative-view` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/linear-comparative-view/src/MultiWaySyntenyDisplay/laneTrackConfigSchema.ts).

A strip drawn in every lane through that lane's own frame, from each
genome's own track or computed from its sequence, on one value scale
shared by every lane. Its marks are the mark display's, drawn in the strip:
`bar`, `line`, `point`, `rule`, and `rect`, which with no `y` fills the
strip, or its row where features overlap. A `text` or `link` mark is not
drawn, and the strip's title says so.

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
| <span id="slot-name">**name**</span><br>[`string`](/docs/config_guides/slot_types#string) = <code>''</code> | label of the entry's band |
| <span id="slot-tracks">**tracks**</span><br>[`stringArray`](/docs/config_guides/slot_types#stringarray) = <code>[]</code> | the trackIds the lanes draw the entry from, matched to a lane by the track's assembly. An entry spelling `{assembly}`, such as `{assembly}-gc5Base`, names in each lane the track whose id has that lane's genome, or any of its aliases, written there. Plain ids outrank `{assembly}` entries, and an earlier entry outranks a later one. A lane no entry names draws an empty band |
| <span id="slot-fromsequence">**fromSequence**</span><br>[`maybeFrozen`](/docs/config_guides/slot_types#the-maybe-types) | an adapter computing its features from the sequence alone, such as `{ type: 'GCContentAdapter' }` or `MotifListAdapter`, which each lane that `tracks` names nothing for reads through that lane's own genome. Any other adapter reads one file at every lane's coordinates, so it is read by no lane and the band's title says so. A lane reads it only while its window is under 5 Mb, since that window is the sequence it downloads, and the band's title tells the reader to zoom in past that |
| <span id="slot-height">**height**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>24</code> | px of band the entry takes in each lane |
| <span id="slot-encoding">**encoding**</span><br>[MultiWayLaneTrackEncoding](../multiwaylanetrackencoding) | `y.scale`, the scale every lane's strip shares, a [MultiWayLaneTrackEncoding](../multiwaylanetrackencoding). |
| <span id="slot-origin">**origin**</span><br>[`number`](/docs/config_guides/slot_types#number) = <code>0</code> | The value bars grow from and a line drops to across a gap, as the mark display's `origin`; the scale reaches it whenever a bar draws, unless a log scale cannot. |
| <span id="slot-marks">**marks**</span><br>[list of Mark entries](../linearmarkdisplay#slot-marksencodingshapevalue) | The mark display's marks, drawn in each lane's strip; a mean such as a bigWig's `score` compares across lanes, where a `count` or `sum` reads denser on a zoomed-out lane. A mark's `minBpPerPx` and `maxBpPerPx` gate it at each lane's own zoom. |
