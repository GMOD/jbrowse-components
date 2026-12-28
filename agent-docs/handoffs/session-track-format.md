---
name: session-track-format
description: A saved session's display finds its config by type since 1e41f12e2f, and three follow-ups are unbuilt, first `jbrowse validate` passing tracks that will not open. Two that the release turns on are in todo/.
---

# Finish the short session track format

State as of 2026-12-27. Nothing below is built, and the order is by value. The
two follow-ups to fix before v5.0.0 are in `todo/`:
`a-display-id-outranks-its-type.md` and
`a-malformed-view-takes-its-good-tracks.md`.

Since `1e41f12e2f` a saved track can be:

```json
{
  "type": "VariantTrack",
  "configuration": "svs",
  "displays": [{ "type": "LinearVariantDisplay" }]
}
```

`5047069efc` drops a track whose display does not resolve, with a notice. The
reviews found no session that opened before these two commits and loses a track
after them.

## Next

### 1. `jbrowse validate` checks every open track

All of these print "looks good" today:

- a saved track with an unknown `configuration`, no `displays`, or a display
  type its track does not offer
- an authored entry with a misspelt display type, or `LinearAlignmentsDisplay`
  on a VCF
- a track on another assembly than its view

`checkViewReferences` in `validateConfig.ts` skips an entry with no `trackId`,
which is every saved track, and does not walk a synteny view's
`levels[].tracks`. The manifest lists each track's `displayTypes`. Warn rather
than error where the config declares plugins. A prototype of the trackId and
display type checks flagged nothing in 167 committed configs; the assembly check
was not prototyped.

### 2. A linear genome view takes a whole track config in `tracks`

`{ "trackId", "uri", "assemblyNames" }` opens in the circular, dotplot and
synteny views and is refused in a linear one, which needs a `sessionTracks` entry
and a reference to it. In the figure specs, 237 of 254 session tracks are opened
once, in a linear view or row.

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
- **Colin's call:** whether such a track is listed in the track selector.
  ADR-084 says no, and closing it discards it. The recommendation is to keep
  that, so `sessionTracks` is how a spec lists a track.

### 3. Docs that teach the old form or are wrong

- `website/docs/urlparams.md`, `website/docs/config_guides/gwas_track.md` and
  the `jbrowse-authoring` skill's `references/session-spec.md` teach a nested
  `displaySnapshot`. The skill never shows the flat form.
- The `TrackInit` comment in `packages/core/src/util/tracks.ts`, which
  `automating.md` includes, says `trackSnapshot` applies to the track config. It
  sets track state, such as `pinned`.
- `website/docs/config_guides/default_session.md` says a missing track fails
  "with no error in the browser". The app shows a notice.

## Ruled out

- **Exporting without the display id.** A 4-track session went from 684 to 654
  characters once deflated for a link.
- **Leaving out `displays` or the track's `type`.** `"tracks": ["svs"]` is
  already shorter, and `5047069efc` drops such a track on purpose.
- **One form for saved and authored tracks.** ADR-099 keeps them apart.
- **Deleting the `${trackId}-${type}` ids.** Track edits are stored by them.

## Not tested

Desktop, a real share link, and undo in JBrowse Web.
