---
name: a-linear-view-opens-a-whole-track-config
description: "A whole track config in `tracks` opens in the circular, dotplot and synteny views and is refused in a linear one, which needs a `sessionTracks` entry too; 237 of 254 session tracks in the figure specs would lose that entry."
---

# A linear view opens a whole track config

`{ "trackId", "uri", "assemblyNames" }` opens in the circular, dotplot and
synteny views and is refused in a linear one, which needs a `sessionTracks` entry
and a reference to it. In the figure specs, 237 of 254 session tracks are opened
once, in a linear view or row.

**Ruling**: such a track stays out of the track selector and closing it discards
it, as ADR-084 has it for every view-local config. `sessionTracks` is how a spec
lists a track.

- `launchTrack` already takes `inlineConf`. `launchTrackInit`
  (`plugins/linear-genome-view/src/TrackModifiers/index.ts`) has to pass it,
  through `inlineTrackConf`, which moves from synteny-core to core.
- The refusal is also in `INLINE_CONFIG_VIEWS` (`scripts/configJsonSchema.ts`),
  `COMPARATIVE_VIEWS` (`validateConfig.ts`, which other checks read too) and the
  test "a linear genome view opens no whole config".
- `assemblyNames` could default to the view's assembly, which 228 of those 237
  repeat.
- Display settings beside a `uri` go in `displayDefaults`: `type` there is the
  track's, where on a plain entry it is the display's.

ADR-099 keeps saved and authored tracks as two forms; this changes only the
authored one.

## Ruled out for the saved form

- Exporting without the display id: a 4-track session went from 684 to 654
  characters once deflated for a link.
- Leaving out `displays` or the track's `type`: `"tracks": ["svs"]` is already
  shorter, and `5047069efc` drops such a track on purpose.
- Deleting the `${trackId}-${type}` ids: track edits are stored by them.
