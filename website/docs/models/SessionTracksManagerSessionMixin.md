---
id: sessiontracksmanagersessionmixin
title: SessionTracksManagerSessionMixin
description: "Adds session tracks to a session, and stores the user's edits to any track as a delta against its base config."
sidebar_label: Mixin -> SessionTracksManagerSessionMixin
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/product-core/src/Session/SessionTracks.ts).

Adds session tracks to a session, and stores the user's edits to any track
as a delta against its base config.

Each section ends with the members a composed model contributes, linked to the page that documents them.

## Properties

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="property-sessiontracks">**sessionTracks**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>types.stripDefault( types.array(…</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>types.stripDefault(&#10;&#160;&#160;types.array(pluginManager.pluggableConfigSchemaType('track')),&#10;&#160;&#160;[],&#10;)</code></pre></dialog></span> | Tracks the session added, each entry the base its edits (trackConfigDeltas) diff against, as a config.json entry is for a config track. |
| <span id="property-trackconfigdeltas">**trackConfigDeltas**</span><br><code>Record&lt;string, PlainTrackConfig&gt;</code> · default <code>{}</code> | Per-track config overrides, keyed by trackId, stored as a *delta* against the base config (the sessionTracks or jbrowse.tracks entry) rather than a full copy — so a later change to an untouched field of the base still flows through (see trackConfigDelta.ts). A `null` member resets a slot the base sets. An admin's edits land here too, and reach jbrowse.tracks only through `promoteTrackConfigDeltas`. Frozen (not a typed track array) on purpose: a typed create() would fill defaults, erasing the "unset vs default" distinction the delta merge relies on.<br><br>`stripDefault` for the reason every other persisted prop beside it has it: without it the empty map is written into every snapshot and every share link, so a session that never overrode a track still ships `"trackConfigDeltas":{}`. It was the one prop added since that convention without it. |

<details class="inherited-members" data-pagefind-ignore>
<summary>6 inherited properties from one model</summary>

From [BaseSessionModel](../basesessionmodel): <span id="property-id">[`id`](../basesessionmodel#property-id)</span>, <span id="property-name">[`name`](../basesessionmodel#property-name)</span>, <span id="property-focusedviewid">[`focusedViewId`](../basesessionmodel#property-focusedviewid)</span>, <span id="property-highlights">[`highlights`](../basesessionmodel#property-highlights)</span>, <span id="property-highlightbands">[`highlightBands`](../basesessionmodel#property-highlightbands)</span>, <span id="property-heldformissingplugins">[`heldForMissingPlugins`](../basesessionmodel#property-heldformissingplugins)</span>

</details>

## Volatiles

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="volatile-editabletrackconfigs">**editableTrackConfigs**</span><br><code>Map&lt;string, EditableTrackConfig&gt;</code> | Per-track private working copies, keyed by trackId. A plain Map — not observable, not persisted — mirroring the pluginManager hydration cache: it holds the live MST config node a shown track's in-place quick-edits mutate, so the shared frozen base is never touched. See [ADR-032](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/architecture-decision-records/adr-032-track-config-nodes-are-throwaway-views.md).<br><br>Not evicted: it's a pure memoization cache, bounded by the count of distinct tracks shown this session (each entry a lazily-hydrated config node), holding no authoritative state — the persisted delta is the source of truth, and reset/programmatic edits keep a retained copy in sync. Retention is volatile RAM only (never serialized), so it's not worth a reference-counted prune at every track-removal path.<br><br>Each entry stores the resolved config it mirrors, so a delta or base replaced from outside this mixin invalidates it — see `getEditableTrackConfig`. |
| <span id="volatile-pendingtracksaves">**pendingTrackSaves**</span><br><code>Map&lt;() =&gt; void, Timeout&gt;</code> | The save each edited working copy is waiting on, with its timer. |

<details class="inherited-members" data-pagefind-ignore>
<summary>7 inherited volatiles from 2 models</summary>

From [BaseSessionModel](../basesessionmodel): <span id="volatile-selection">[`selection`](../basesessionmodel#volatile-selection)</span>, <span id="volatile-selectiontrackid">[`selectionTrackId`](../basesessionmodel#volatile-selectiontrackid)</span>, <span id="volatile-hovered">[`hovered`](../basesessionmodel#volatile-hovered)</span>, <span id="volatile-queueofdialogs">[`queueOfDialogs`](../basesessionmodel#volatile-queueofdialogs)</span>, <span id="volatile-preferencesoverrides">[`preferencesOverrides`](../basesessionmodel#volatile-preferencesoverrides)</span>

From [SnackbarModel](../snackbarmodel): <span id="volatile-snackbarmessages">[`snackbarMessages`](../snackbarmodel#volatile-snackbarmessages)</span>, <span id="volatile-errordialog">[`errorDialog`](../snackbarmodel#volatile-errordialog)</span>

</details>

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-trackbasesbyid">**trackBasesById**</span><br><code>Map&lt;string, TrackConfigEntry&gt;</code> | Each track's base by trackId: its sessionTracks entry, else its config.json entry. Rebuilt when either list changes, never on an edit. |
| <span id="getter-tracks">**tracks**</span><br><code>TrackConfigEntry[]</code> | Session tracks first, then the config tracks, each with its edits. An edit copies the list of bases and lays each delta at its track's position, so past that copy it costs the count of edited tracks. |
| <span id="getter-promotabletrackids">**promotableTrackIds**</span><br><code>string[]</code> | The edited tracks `promoteTrackConfigDeltas` can write: those whose base is a config.json entry. A session track's delta has no file to go to. |

<details class="inherited-members" data-pagefind-ignore>
<summary>16 inherited getters from 3 models</summary>

From [TracksManagerSessionMixin](../tracksmanagersessionmixin): <span id="getter-trackcatalog">[`trackCatalog`](../tracksmanagersessionmixin#getter-trackcatalog)</span>

From [BaseSessionModel](../basesessionmodel): <span id="getter-root">[`root`](../basesessionmodel#getter-root)</span>, <span id="getter-highlightsvisible">[`highlightsVisible`](../basesessionmodel#getter-highlightsvisible)</span>, <span id="getter-highlightlabelsvisible">[`highlightLabelsVisible`](../basesessionmodel#getter-highlightlabelsvisible)</span>, <span id="getter-jbrowse">[`jbrowse`](../basesessionmodel#getter-jbrowse)</span>, <span id="getter-rpcmanager">[`rpcManager`](../basesessionmodel#getter-rpcmanager)</span>, <span id="getter-configuration">[`configuration`](../basesessionmodel#getter-configuration)</span>, <span id="getter-adminmode">[`adminMode`](../basesessionmodel#getter-adminmode)</span>, <span id="getter-textsearchmanager">[`textSearchManager`](../basesessionmodel#getter-textsearchmanager)</span>, <span id="getter-assemblies">[`assemblies`](../basesessionmodel#getter-assemblies)</span>, <span id="getter-dialogcomponent">[`DialogComponent`](../basesessionmodel#getter-dialogcomponent)</span>, <span id="getter-dialogprops">[`DialogProps`](../basesessionmodel#getter-dialogprops)</span>, <span id="getter-animationmode">[`animationMode`](../basesessionmodel#getter-animationmode)</span>, <span id="getter-scrollzoom">[`scrollZoom`](../basesessionmodel#getter-scrollzoom)</span>, <span id="getter-numbergrouping">[`numberGrouping`](../basesessionmodel#getter-numbergrouping)</span>

From [SnackbarModel](../snackbarmodel): <span id="getter-snackbarmessageset">[`snackbarMessageSet`](../snackbarmodel#getter-snackbarmessageset)</span>

</details>

## Methods

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="method-withtrackedits">**withTrackEdits**</span><br><code>(base: TrackConfigEntry) =&gt; TrackConfigEntry</code> | `base` with its delta (trackConfigDeltas) merged over it, or `base` itself by identity when it has none, which keeps the hydration cache warm. |
| <span id="method-withsequenceedits">**withSequenceEdits**</span><br><code>(sequence: AnyTrackConfig) =&gt; AnyTrackConfig</code> | An assembly's sequence track with its delta (trackConfigDeltas) merged over it, the same as any track's. Its base is a snapshot of the assembly's node, so an edit lands in a working copy and a delta rather than in the assembly config. |
| <span id="method-basetrackconfig">**baseTrackConfig**</span><br><code>(trackId: string) =&gt; TrackConfigEntry &#124; undefined</code> | The entry `trackId` edits over, hydrated: the one the session added it with, its config.json entry, or its hub's (`trackBaseById`), else the assembly sequence it names. What a display's "is this arranged" and "reset" compare its live config against. Per-id reactive, and resolving an alias, like `getTrackById`. |
| <span id="method-geteditabletrackconfig">**getEditableTrackConfig**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(trackId, schemaType) =&gt; AnyConfigurationModel &#124; …</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(trackId: string, schemaType: IAnyType) =&gt; AnyConfigurationModel &#124; undefined</code></pre></dialog></span> | The config node `trackId` resolves to: a live node as it stands, otherwise a private working copy of its current frozen (base+delta) config, so a shown track's in-place quick-edits (setSlot) mutate this copy and never the shared frozen base (see ADR-032). The session saves an edit to the copy as a delta 400 ms after the last one, or when `savePendingTrackEdits` asks. Called by TrackConfigurationReference during lazy hydration.<br><br>Cached against the resolved config it was built from, not by trackId alone. A write this mixin makes re-stamps the entry, so the copy an edit is still being typed into is never swapped out mid-keystroke; a delta or base replaced from outside — an undo's `applySnapshot` on the session, a session restore, a session track deleted and added again under its id — cannot, so the next read rebuilds the copy from what now resolves. Per-id reactive on the node rather than the config, so a display reading its config does not recompute when the track's working copy is persisted. Per schema type as well, since an id re-added under another track type resolves through that type's reference. |
| <span id="method-gettrackconfigchanges">**getTrackConfigChanges**</span><br><code>(trackId: string) =&gt; TrackConfigChange[]</code> | The overridden slots for `trackId` (empty when it has no delta): each changed setting's path, its base/default value and the edited value. Drives the "view changes" dialog opened from the edited badge. |
| <span id="method-istrackoverride">**isTrackOverride**</span><br><code>(trackId: string) =&gt; boolean</code> | Whether `trackId` has an edit over its base config, which drives the "Reset track settings" item and the edited badge. Changed slots, not mere presence in trackConfigDeltas: a delta can hold only content-free display stubs, which must not read as an override. |

<details class="inherited-members" data-pagefind-ignore>
<summary>10 inherited methods from 3 models</summary>

From [TracksManagerSessionMixin](../tracksmanagersessionmixin): <span id="method-canonicaltrackid">[`canonicalTrackId`](../tracksmanagersessionmixin#method-canonicaltrackid)</span>, <span id="method-gettrackbyid">[`getTrackById`](../tracksmanagersessionmixin#method-gettrackbyid)</span>, <span id="method-assemblysequencebyid">[`assemblySequenceById`](../tracksmanagersessionmixin#method-assemblysequencebyid)</span>, <span id="method-trackbasebyid">[`trackBaseById`](../tracksmanagersessionmixin#method-trackbasebyid)</span>, <span id="method-gettracksbyid">[`getTracksById`](../tracksmanagersessionmixin#method-gettracksbyid)</span>

From [ReferenceManagementSessionMixin](../referencemanagementsessionmixin): <span id="method-getreferringmultiple">[`getReferringMultiple`](../referencemanagementsessionmixin#method-getreferringmultiple)</span>, <span id="method-getreferring">[`getReferring`](../referencemanagementsessionmixin#method-getreferring)</span>

From [BaseSessionModel](../basesessionmodel): <span id="method-getpreferencedefault">[`getPreferenceDefault`](../basesessionmodel#method-getpreferencedefault)</span>, <span id="method-getpreference">[`getPreference`](../basesessionmodel#method-getpreference)</span>, <span id="method-getpreferencechanges">[`getPreferenceChanges`](../basesessionmodel#method-getpreferencechanges)</span>

</details>

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-addsessiontrackconf">**addSessionTrackConf**</span><br><code>(trackConf: AnyConfiguration) =&gt; AnyTrackConfig &#124; undefined</code> | Add a track config to *this session*: it is added to `sessionTracks`, travels with the session when it is saved or shared, and never reaches the config.json the server hands every visitor.<br><br>**The default destination.** Everything that is not an Add-track workflow wants this one, whoever is looking — a session spec's `sessionTracks`, a URL's `&sessionTracks=`, and every track a feature stands up on the user's behalf. Mirrors `addSessionConnectionConf` in the connections mixins.<br><br>Returns the entry, which is the track's base: edit the track through `updateTrackConfiguration` or a display's `setConf`, not the entry. |
| <span id="action-publishtrackconf">**publishTrackConf**</span><br><code>(trackConf: AnyConfiguration) =&gt; AnyTrackConfig &#124; undefined</code> | Publish a track config to the shared catalog if this user can, and fall back to their session if they cannot: an admin's goes to `jbrowse.tracks`, which the admin server writes back into the config.json every visitor is served; everyone else's goes to `sessionTracks`.<br><br>**Call it only from the "Add track" workflows**, where an admin adding a track means to add it for the whole site. For a track a feature creates on the user's behalf (a search result, a computed consensus, a reconstruction's segment labels), one admin click on this publishes it to every visitor, and each later click publishes another copy, because the per-launch trackId prevents deduplication. Use `addSessionTrackConf` above for those.<br><br>An admin's track still goes to the session when it names an assembly the config.json does not contain: a session spec's assembly, a MAF sample's genome, or a comparative view's synthesized pair. The Add-track widget takes its assembly from the containing view, so an admin adding a track in such a view passes a name no visitor can resolve. A published entry would go to every visitor, and no visitor could draw it. A session entry keeps the track usable and writes no dangling entry; a snackbar names the assembly that caused the fallback.<br><br>**The snackbar names the assembly and not the track**, so a batch produces one message: `pushSnackbarMessage` dedupes on the exact text, and `BulkAddTracksWorkflow` publishes in a loop. Including the track name would show one snackbar per file to an admin adding thirty. The assembly is all the admin needs to act on. |
| <span id="action-addtrackconf">**addTrackConf**</span><br><code>(trackConf: AnyConfiguration) =&gt; AnyTrackConfig &#124; undefined</code> | Deprecated alias of `addSessionTrackConf`. Call that, or `publishTrackConf`. |
| <span id="action-updatetrackconfiguration">**updateTrackConfiguration**</span><br><code>(trackConf: PlainTrackConfig) =&gt; void</code> | Persist an edited track config as a delta (trackConfigDeltas) against its base (`baseTrackConfig`) — only the changed slots — so the edits persist, are shared, undo and reset, while changes to untouched fields of the base still flow through. An admin's edit is a delta like anyone's: it reaches the config.json the server hands every visitor only through `promoteTrackConfigDeltas`. |
| <span id="action-savependingtrackedits">**savePendingTrackEdits**</span><br><code>() =&gt; void</code> | Save the track edits still waiting out their 400 ms. Undo, a share link, an export and the save a closing session makes call it before they read the session's snapshot; an autosave need not, since the save itself wakes it. |
| <span id="action-promotetrackconfigdeltas">**promoteTrackConfigDeltas**</span><br><code>(trackId?: string) =&gt; void</code> | Write this session's track edits into the base configs — the config.json an admin server hands every visitor — and drop the deltas they were held in. One track's, or every track's when `trackId` is omitted, of `promotableTrackIds`: a session track's edits stay in the session. An admin's alone: anyone else's base is the in-memory copy of a file they cannot write. |
| <span id="action-resettrackconfiguration">**resetTrackConfiguration**</span><br><code>(trackId: string) =&gt; void</code> | Drop a track's delta (trackConfigDeltas) so it reverts to its base, the sessionTracks or jbrowse.tracks entry. Unlike deleteTrackConf this does not dereference the track from open views — the base config re-resolves in place, so an open track stays open and simply reverts. |
| <span id="action-deletetrackconf">**deleteTrackConf**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(trackConf) =&gt; (ConfigNodeProps&lt;…&gt; &amp; ConfigNodeActions &amp;…</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(trackConf: { trackId: string; }) =&gt; (ConfigNodeProps&lt;TrackConfigDefinition&gt; &amp; ConfigNodeActions &amp; ConfigNodeBrand&lt;TrackConfigSchema&gt; &amp; { readonly [key: string]: unknown; })[] &#124; undefined</code></pre></dialog></span> |  |
| <span id="action-deletetrackconfwithundo">**deleteTrackConfWithUndo**</span><br><code>(trackConf: AnyTrackConfig) =&gt; void</code> | `deleteTrackConf` as one undoable step, then a snackbar whose Undo puts the track back (`restoreTrackConf`). Ctrl+Z restores it the same way, because the config.json half of the delete is outside the session the history snapshots. The track menu's Delete track calls this. |
| <span id="action-deletetrackconfswithundo">**deleteTrackConfsWithUndo**</span><br><code>(trackConfs: AnyTrackConfig[]) =&gt; void</code> | `deleteTrackConfWithUndo` for several tracks: one undoable step and one snackbar. The track selector's bulk Delete tracks calls this. |
| <span id="action-restoretrackconf">**restoreTrackConf**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>({ configEntry, sessionEntry, connectionEntry, delta, shownIn,…</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>({ configEntry, sessionEntry, connectionEntry, delta, shownIn, }: DeletedTrack) =&gt; void</code></pre></dialog></span> | Put back a track `deleteTrackConfWithUndo` deleted: its config at its old place, its edits, and its entry in each view still open that showed it and does not show it again already. |

<details class="inherited-members" data-pagefind-ignore>
<summary>28 inherited actions from 3 models</summary>

From [ReferenceManagementSessionMixin](../referencemanagementsessionmixin): <span id="action-dereferencetrack">[`dereferenceTrack`](../referencemanagementsessionmixin#action-dereferencetrack)</span>

From [BaseSessionModel](../basesessionmodel): <span id="action-setselection">[`setSelection`](../basesessionmodel#action-setselection)</span>, <span id="action-clearselection">[`clearSelection`](../basesessionmodel#action-clearselection)</span>, <span id="action-sethovered">[`setHovered`](../basesessionmodel#action-sethovered)</span>, <span id="action-sethighlightsvisible">[`setHighlightsVisible`](../basesessionmodel#action-sethighlightsvisible)</span>, <span id="action-sethighlightlabelsvisible">[`setHighlightLabelsVisible`](../basesessionmodel#action-sethighlightlabelsvisible)</span>, <span id="action-addhighlight">[`addHighlight`](../basesessionmodel#action-addhighlight)</span>, <span id="action-removehighlight">[`removeHighlight`](../basesessionmodel#action-removehighlight)</span>, <span id="action-updatehighlight">[`updateHighlight`](../basesessionmodel#action-updatehighlight)</span>, <span id="action-sethighlights">[`setHighlights`](../basesessionmodel#action-sethighlights)</span>, <span id="action-setpreferenceoverride">[`setPreferenceOverride`](../basesessionmodel#action-setpreferenceoverride)</span>, <span id="action-clearpreferenceoverrides">[`clearPreferenceOverrides`](../basesessionmodel#action-clearpreferenceoverrides)</span>, <span id="action-clearpreferenceoverride">[`clearPreferenceOverride`](../basesessionmodel#action-clearpreferenceoverride)</span>, <span id="action-setscrollzoom">[`setScrollZoom`](../basesessionmodel#action-setscrollzoom)</span>, <span id="action-setname">[`setName`](../basesessionmodel#action-setname)</span>, <span id="action-setfocusedviewid">[`setFocusedViewId`](../basesessionmodel#action-setfocusedviewid)</span>, <span id="action-removeactivedialog">[`removeActiveDialog`](../basesessionmodel#action-removeactivedialog)</span>, <span id="action-queuedialog">[`queueDialog`](../basesessionmodel#action-queuedialog)</span>, <span id="action-removedialog">[`removeDialog`](../basesessionmodel#action-removedialog)</span>

From [SnackbarModel](../snackbarmodel): <span id="action-notify">[`notify`](../snackbarmodel#action-notify)</span>, <span id="action-notifyerror">[`notifyError`](../snackbarmodel#action-notifyerror)</span>, <span id="action-seterrordialog">[`setErrorDialog`](../snackbarmodel#action-seterrordialog)</span>, <span id="action-pushsnackbarmessage">[`pushSnackbarMessage`](../snackbarmodel#action-pushsnackbarmessage)</span>, <span id="action-notifyprogress">[`notifyProgress`](../snackbarmodel#action-notifyprogress)</span>, <span id="action-setsnackbarprogress">[`setSnackbarProgress`](../snackbarmodel#action-setsnackbarprogress)</span>, <span id="action-popsnackbarmessage">[`popSnackbarMessage`](../snackbarmodel#action-popsnackbarmessage)</span>, <span id="action-removesnackbarmessage">[`removeSnackbarMessage`](../snackbarmodel#action-removesnackbarmessage)</span>, <span id="action-removesnackbarentry">[`removeSnackbarEntry`](../snackbarmodel#action-removesnackbarentry)</span>

</details>
