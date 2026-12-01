---
name: site-wide-track-type-defaults-from-config
description: An admin cannot set a config.json default for every track of a type, only per-track `displayDefaults`. A static `configuration.trackTypeDefaults` is feasible and waits on whether the need is real.
---

# Site-wide track-type defaults from config

An admin cannot set a `config.json` default for every track of a type, only a
track's own `displayDefaults`. Waits on whether the need is real. ADR-111 backed
out a user-editable layer; a static admin tier needs none of that machinery,
since a share link opens on the same `config.json`. Two lessons bind it:
at-default and unset are the same bytes (ADR-063), and no read-time cascade in
`getConf` (ADR-046, ~60% on every read).

**Shape**: `configuration.trackTypeDefaults: { [TrackType]: displayDefaults }`,
read once at PluginManager construction, keyed by track type (one display serves
two track types), routed by ADR-134's router and compiled into track-scoped
variant schemas by generalizing `multiQuantitativeDisplaySchemas` (ADR-172). A
key no display takes warns once. No UI, no session state, no bakes.

Costs: `createBaseTrackConfig` has no track-type name, so each track schema
builds `displays` through the helper; nested sub-schemas need generic derivation;
a whole-written object (ADR-236) takes its whole object; the value threads
through each product; `jbrowse-img`'s `renderRegion.ts` drops unknown
`configuration` keys. Pin ADR-172's round trip, a session track, the delta-reset
path and the per-track opt-out after an unrelated edit. Lands as an ADR amending
ADR-172.

**Declined: a `Core-preProcessTrackConfig` merge.** It is ADR-172's deleted seed:
a user's stock value comes back as the site value on hydration, and an opt-out
holds only until any other setting is edited.
