---
name: a-display-id-outranks-its-type
description: "A saved display whose displayId belongs to a config entry of another type leaves its track on Loading with no notice. Look the entry up by type alone, and migrate a retired display that names no id."
metadata:
  area: sessions
  category: ready
  order: 2
  first_move: "drop the `id` argument of `resolveDisplayConf` (`packages/core/src/util/displayChoice.ts`) and its callers, then run `DisplayConfigByType.test.ts` and `configurationSchema.test.ts`"
---

# A display id outranks its type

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
  `assertDisplaysResolve`. The two tests in the first move passed with that
  change.
- `migrateDisplay` (`packages/product-core/src/sessionMigrations/index.ts`)
  returns early when `configuration` is not a string, so a retired type written
  with no id loses what its migration supplies:
  `{ "type": "LinearSNPCoverageDisplay" }` opens with the pileup on. The
  settings it collects are keyed by displayId, so a display with none needs one
  derived. Keep the id there otherwise: it chooses between two retired entries.

## Done when

The pair above opens, and a `LinearSNPCoverageDisplay` with no `configuration`
opens with the pileup off.
