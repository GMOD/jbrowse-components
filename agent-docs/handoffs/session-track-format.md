---
name: session-track-format
description: A saved session's display finds its config by type since 1e41f12e2f, and five follow-ups are unbuilt, first dropping the id lookup, a bad value that removes a whole view for good, and validate passing tracks that will not open.
---

# Finish the short session track format

State as of 2026-12-25. Nothing below is built. Two Opus reviews and a read of
the code produced the list, and the order is by value.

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

### 1. Look a display's config up by type alone

`resolveDisplayConf` (`packages/core/src/util/displayChoice.ts`) tries the
displayId first, whatever type it belongs to. With this config display and this
saved display, the track stays on "Loading…" with no notice:

```json
{ "type": "LinearMarkDisplay", "displayId": "d1" }
{ "type": "LinearBasicDisplay", "configuration": "d1" }
```

- An admin who changes a display's type and keeps its custom id gets this, and
  so does an agent that edits only `type` in an exported session.
- A track config keeps one display per type (`preprocessTrackConfigSnapshot`),
  so the id can only agree with the type or be wrong. Drop the `id` argument
  there and in its callers, `DisplayConfigurationReference` and
  `assertDisplaysResolve`. `DisplayConfigByType.test.ts` and
  `configurationSchema.test.ts` passed with that change.
- `migrateDisplay` (`packages/product-core/src/sessionMigrations/index.ts`)
  returns early when `configuration` is not a string, so a retired type written
  with no id loses what its migration supplies:
  `{ "type": "LinearSNPCoverageDisplay" }` opens with the pileup on. The
  settings it collects are keyed by displayId, so a display with none needs one
  derived. Keep the id there otherwise: it chooses between two retired entries.

### 2. One bad value costs its track, not its view

`dropMalformedViews` (`packages/product-core/src/dropMalformedViews.ts`, from
`d182e8d823`, in no release yet) removes a whole view when any value in it is
refused.

- Two linear views, the first holding a good track and one with
  `"minimized": "yes"`: the first view goes, good track included.
- Nothing holds the removed view, and `saveSessionSnapshot` writes the reduced
  session over the stored one, so it is gone for good. That half is from reading
  the code; Desktop was not checked.
- Either drop the refused track first and the view only if it is still refused,
  or hold the view as `heldForMissingPlugins` does. The first is simpler.

### 3. `jbrowse validate` checks every open track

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

### 4. A linear genome view takes a whole track config in `tracks`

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

### 5. Docs that teach the old form or are wrong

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
