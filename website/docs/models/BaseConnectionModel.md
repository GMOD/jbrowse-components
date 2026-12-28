---
id: baseconnectionmodel
title: BaseConnectionModel
description: "Holds the tracks a connection has loaded. Each connection type overrides connect to fetch them from its source."
sidebar_label: Connection -> BaseConnectionModel
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/core/src/pluggableElementTypes/models/BaseConnectionModelFactory.ts).

Holds the tracks a connection has loaded. Each connection type overrides
`connect` to fetch them from its source.

## Properties

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="property-tracks">**tracks**</span><br><code>TrackConfigEntry[]</code> · default <code>[]</code> |  |
| <span id="property-configuration">**configuration**</span><br><code><a href="../../config/baseconnection">BaseConnectionConfig</a></code> | The config node this model reads its settings from, through `getConf`. |
| <span id="property-silent">**silent**</span><br><code>boolean</code> · default <code>false</code> | set when the connection is being re-established on session load (its open tracks are already restored from `connectionTrackConfigs`), so `doConnect` suppresses first-connect side effects like launching a view or a success snackbar. Runtime-only: connection instances aren't serialized. |

## Volatiles

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="volatile-loading">**loading**</span><br><code>boolean</code> | true while `connect()` is fetching this connection's tracks; drives a loading affordance in the track selector. Distinct from an empty `tracks` array, which is also the state of a connection that loaded successfully but has no tracks. |

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-connectionid">**connectionId**</span><br><code>string</code> | the connection's unique id, resolved from its configuration (the config is the source of truth; connection names are not guaranteed unique) |
| <span id="getter-name">**name**</span><br><code>string</code> |  |

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-connect">**connect**</span><br><code>() =&gt; Promise&lt;void&gt;</code> | no-op hook; concrete connections (UCSC/JB2 track hubs, etc.) override this to fetch and populate their `tracks`. A connect that throws is reported by the connection's name and drops the connection, so an override handles no errors of its own. |
| <span id="action-setloading">**setLoading**</span><br><code>(loading: boolean) =&gt; void</code> |  |
| <span id="action-addtrackconf">**addTrackConf**</span><br><code>(trackConf: Record&lt;string, unknown&gt;) =&gt; TrackConfigEntry</code> |  |
| <span id="action-addtrackconfs">**addTrackConfs**</span><br><code>(trackConfs: Record&lt;string, unknown&gt;[]) =&gt; void</code> | Appends the tracks, expanding a loose `{ trackId, uri }` one as `jbrowse.tracks` does. One whose type comes from a plugin this JBrowse does not have is left out, and a warning names those types once `connect` settles. |
| <span id="action-settrackconfs">**setTrackConfs**</span><br><code>(trackConfs: Record&lt;string, unknown&gt;[]) =&gt; void</code> |  |
