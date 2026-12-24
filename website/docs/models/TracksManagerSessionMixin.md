---
id: tracksmanagersessionmixin
title: TracksManagerSessionMixin
description: "Adds track configs to a session: looking one up by trackId among the config's tracks, assembly sequences and connection tracks, and adding or editing one."
sidebar_label: Mixin -> TracksManagerSessionMixin
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/product-core/src/Session/Tracks.ts).

Adds track configs to a session: looking one up by trackId among the
config's tracks, assembly sequences and connection tracks, and adding or
editing one.

Each section ends with the members a composed model contributes, linked to the page that documents them.

## Properties

<details class="inherited-members" data-pagefind-ignore open>
<summary>6 inherited properties from one model</summary>

From [BaseSessionModel](../basesessionmodel): <span id="property-id">[`id`](../basesessionmodel#property-id)</span>, <span id="property-name">[`name`](../basesessionmodel#property-name)</span>, <span id="property-focusedviewid">[`focusedViewId`](../basesessionmodel#property-focusedviewid)</span>, <span id="property-highlights">[`highlights`](../basesessionmodel#property-highlights)</span>, <span id="property-highlightbands">[`highlightBands`](../basesessionmodel#property-highlightbands)</span>, <span id="property-heldformissingplugins">[`heldForMissingPlugins`](../basesessionmodel#property-heldformissingplugins)</span>

</details>

## Volatiles

<details class="inherited-members" data-pagefind-ignore open>
<summary>7 inherited volatiles from 2 models</summary>

From [BaseSessionModel](../basesessionmodel): <span id="volatile-selection">[`selection`](../basesessionmodel#volatile-selection)</span>, <span id="volatile-selectiontrackid">[`selectionTrackId`](../basesessionmodel#volatile-selectiontrackid)</span>, <span id="volatile-hovered">[`hovered`](../basesessionmodel#volatile-hovered)</span>, <span id="volatile-queueofdialogs">[`queueOfDialogs`](../basesessionmodel#volatile-queueofdialogs)</span>, <span id="volatile-preferencesoverrides">[`preferencesOverrides`](../basesessionmodel#volatile-preferencesoverrides)</span>

From [SnackbarModel](../snackbarmodel): <span id="volatile-snackbarmessages">[`snackbarMessages`](../snackbarmodel#volatile-snackbarmessages)</span>, <span id="volatile-errordialog">[`errorDialog`](../snackbarmodel#volatile-errordialog)</span>

</details>

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-trackbasesbyid">**trackBasesById**</span><br><code>Map&lt;string, TrackConfigEntry&gt;</code> | Each track's base by trackId: the entry its edits diff against. Here the config.json entry, which an edit writes directly. |
| <span id="getter-tracks">**tracks**</span><br><code>TrackConfigEntry[]</code> |  |
| <span id="getter-trackcatalog">**trackCatalog**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>{ trackId: string; name: string; type: string; … }[]</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{ trackId: string; name: string; type: string; assemblyNames: string[]; category: string[]; description: string; }[]</code></pre></dialog></span> | Every track the session can show, as `trackCatalogEntry` records of trackId, name, type, assemblyNames, category and description: `tracks`, the connections' tracks, and each assembly's sequence track, which `tracks` leaves out |

<details class="inherited-members" data-pagefind-ignore>
<summary>15 inherited getters from 2 models</summary>

From [BaseSessionModel](../basesessionmodel): <span id="getter-root">[`root`](../basesessionmodel#getter-root)</span>, <span id="getter-highlightsvisible">[`highlightsVisible`](../basesessionmodel#getter-highlightsvisible)</span>, <span id="getter-highlightlabelsvisible">[`highlightLabelsVisible`](../basesessionmodel#getter-highlightlabelsvisible)</span>, <span id="getter-jbrowse">[`jbrowse`](../basesessionmodel#getter-jbrowse)</span>, <span id="getter-rpcmanager">[`rpcManager`](../basesessionmodel#getter-rpcmanager)</span>, <span id="getter-configuration">[`configuration`](../basesessionmodel#getter-configuration)</span>, <span id="getter-adminmode">[`adminMode`](../basesessionmodel#getter-adminmode)</span>, <span id="getter-textsearchmanager">[`textSearchManager`](../basesessionmodel#getter-textsearchmanager)</span>, <span id="getter-assemblies">[`assemblies`](../basesessionmodel#getter-assemblies)</span>, <span id="getter-dialogcomponent">[`DialogComponent`](../basesessionmodel#getter-dialogcomponent)</span>, <span id="getter-dialogprops">[`DialogProps`](../basesessionmodel#getter-dialogprops)</span>, <span id="getter-animationmode">[`animationMode`](../basesessionmodel#getter-animationmode)</span>, <span id="getter-scrollzoom">[`scrollZoom`](../basesessionmodel#getter-scrollzoom)</span>, <span id="getter-numbergrouping">[`numberGrouping`](../basesessionmodel#getter-numbergrouping)</span>

From [SnackbarModel](../snackbarmodel): <span id="getter-snackbarmessageset">[`snackbarMessageSet`](../snackbarmodel#getter-snackbarmessageset)</span>

</details>

## Methods

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="method-withtrackedits">**withTrackEdits**</span><br><code>(base: TrackConfigEntry) =&gt; TrackConfigEntry</code> | A track's base as the session resolves it, its edits applied. Here the base itself. |
| <span id="method-withsequenceedits">**withSequenceEdits**</span><br><code>(sequence: AnyTrackConfig) =&gt; AnyTrackConfig</code> | An assembly's sequence track as the session resolves it, its edits applied. Here the assembly's live node, which an edit writes directly. |
| <span id="method-canonicaltrackid">**canonicalTrackId**</span><br><code>(id: string) =&gt; string</code> | The trackId `id` names: itself when a track, assembly sequence or connection track has it, else the track listing it in `aliases`, else `id` unchanged. Compare or key an id from a session, link, search index or caller by this. |
| <span id="method-gettrackbyid">**getTrackById**</span><br><code>(id: string) =&gt; AnyTrackConfig &#124; undefined</code> | Config for one trackId — a track, assembly sequence, or connection track — or undefined. Per-id reactive: every display resolves its config through this (via TrackConfigurationReference) and subscribes only to that track's id, so one track's settings edit doesn't re-render the others. An alias resolves to its track, which carries its current trackId. |
| <span id="method-assemblysequencebyid">**assemblySequenceById**</span><br><code>(id: string) =&gt; AnyTrackConfig &#124; undefined</code> | The assembly's own sequence track config under `id`, before any edit, or undefined. |
| <span id="method-trackbasebyid">**trackBaseById**</span><br><code>(id: string) =&gt; TrackConfigEntry &#124; undefined</code> | The entry `id`'s edits diff against: its `trackBasesById` entry, else its connection's entry, which is the copy kept when the track was opened or else the live hub's. |
| <span id="method-gettracksbyid">**getTracksById**</span><br><code>() =&gt; Record&lt;string, AnyTrackConfig&gt;</code> | Every track config the session can resolve, keyed by trackId. Prefer the per-id reactive `getTrackById(id)`: this map is rebuilt over every track on the first read after any edit, and reading it subscribes the caller to all of them. Kept for plugins that look up ids in a non-reactive context. |

<details class="inherited-members" data-pagefind-ignore>
<summary>5 inherited methods from 2 models</summary>

From [ReferenceManagementSessionMixin](../referencemanagementsessionmixin): <span id="method-getreferringmultiple">[`getReferringMultiple`](../referencemanagementsessionmixin#method-getreferringmultiple)</span>, <span id="method-getreferring">[`getReferring`](../referencemanagementsessionmixin#method-getreferring)</span>

From [BaseSessionModel](../basesessionmodel): <span id="method-getpreferencedefault">[`getPreferenceDefault`](../basesessionmodel#method-getpreferencedefault)</span>, <span id="method-getpreference">[`getPreference`](../basesessionmodel#method-getpreference)</span>, <span id="method-getpreferencechanges">[`getPreferenceChanges`](../basesessionmodel#method-getpreferencechanges)</span>

</details>

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-publishtrackconf">**publishTrackConf**</span><br><code>(trackConf: AnyConfiguration) =&gt; TrackConfigEntry &#124; undefined</code> | Add a track config wherever *this user's* catalog edits belong — the "Add track" workflows, where an admin adding a track means to add it for the whole site. `SessionTracksManagerSessionMixin` overrides it to send a non-admin's to the session instead; here there is only the one destination.<br><br>Anything that is not an Add-track workflow wants `addSessionTrackConf`: a track a feature stands up on the user's behalf — a search result, a computed consensus, a reconstruction's labels — is not a catalog entry, and publishing one writes it into the config.json every visitor is served, once per click. |
| <span id="action-updatetrackconfiguration">**updateTrackConfiguration**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(trackConf: { [key: string]: unknown; … }) =&gt; void</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(trackConf: { [key: string]: unknown; trackId: string; }) =&gt; void</code></pre></dialog></span> | Persist edited track config back to the in-memory jbrowse config. The session-tracks mixin overrides this so a non-admin's edits become a shareable session-track override instead. |
| <span id="action-deletetrackconf">**deleteTrackConf**</span><br><code>(trackConf: { trackId: string; }) =&gt; void</code> |  |

<details class="inherited-members" data-pagefind-ignore>
<summary>28 inherited actions from 3 models</summary>

From [ReferenceManagementSessionMixin](../referencemanagementsessionmixin): <span id="action-dereferencetrack">[`dereferenceTrack`](../referencemanagementsessionmixin#action-dereferencetrack)</span>

From [BaseSessionModel](../basesessionmodel): <span id="action-setselection">[`setSelection`](../basesessionmodel#action-setselection)</span>, <span id="action-clearselection">[`clearSelection`](../basesessionmodel#action-clearselection)</span>, <span id="action-sethovered">[`setHovered`](../basesessionmodel#action-sethovered)</span>, <span id="action-sethighlightsvisible">[`setHighlightsVisible`](../basesessionmodel#action-sethighlightsvisible)</span>, <span id="action-sethighlightlabelsvisible">[`setHighlightLabelsVisible`](../basesessionmodel#action-sethighlightlabelsvisible)</span>, <span id="action-addhighlight">[`addHighlight`](../basesessionmodel#action-addhighlight)</span>, <span id="action-removehighlight">[`removeHighlight`](../basesessionmodel#action-removehighlight)</span>, <span id="action-updatehighlight">[`updateHighlight`](../basesessionmodel#action-updatehighlight)</span>, <span id="action-sethighlights">[`setHighlights`](../basesessionmodel#action-sethighlights)</span>, <span id="action-setpreferenceoverride">[`setPreferenceOverride`](../basesessionmodel#action-setpreferenceoverride)</span>, <span id="action-clearpreferenceoverrides">[`clearPreferenceOverrides`](../basesessionmodel#action-clearpreferenceoverrides)</span>, <span id="action-clearpreferenceoverride">[`clearPreferenceOverride`](../basesessionmodel#action-clearpreferenceoverride)</span>, <span id="action-setscrollzoom">[`setScrollZoom`](../basesessionmodel#action-setscrollzoom)</span>, <span id="action-setname">[`setName`](../basesessionmodel#action-setname)</span>, <span id="action-setfocusedviewid">[`setFocusedViewId`](../basesessionmodel#action-setfocusedviewid)</span>, <span id="action-removeactivedialog">[`removeActiveDialog`](../basesessionmodel#action-removeactivedialog)</span>, <span id="action-queuedialog">[`queueDialog`](../basesessionmodel#action-queuedialog)</span>, <span id="action-removedialog">[`removeDialog`](../basesessionmodel#action-removedialog)</span>

From [SnackbarModel](../snackbarmodel): <span id="action-notify">[`notify`](../snackbarmodel#action-notify)</span>, <span id="action-notifyerror">[`notifyError`](../snackbarmodel#action-notifyerror)</span>, <span id="action-seterrordialog">[`setErrorDialog`](../snackbarmodel#action-seterrordialog)</span>, <span id="action-pushsnackbarmessage">[`pushSnackbarMessage`](../snackbarmodel#action-pushsnackbarmessage)</span>, <span id="action-notifyprogress">[`notifyProgress`](../snackbarmodel#action-notifyprogress)</span>, <span id="action-setsnackbarprogress">[`setSnackbarProgress`](../snackbarmodel#action-setsnackbarprogress)</span>, <span id="action-popsnackbarmessage">[`popSnackbarMessage`](../snackbarmodel#action-popsnackbarmessage)</span>, <span id="action-removesnackbarmessage">[`removeSnackbarMessage`](../snackbarmodel#action-removesnackbarmessage)</span>, <span id="action-removesnackbarentry">[`removeSnackbarEntry`](../snackbarmodel#action-removesnackbarentry)</span>

</details>
