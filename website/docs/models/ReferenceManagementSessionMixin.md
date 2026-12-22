---
id: referencemanagementsessionmixin
title: ReferenceManagementSessionMixin
description: "Adds to a session a lookup of the views and widgets that refer to a track, and an action that hides the track in those views and closes those widgets."
sidebar_label: Mixin -> ReferenceManagementSessionMixin
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/product-core/src/Session/ReferenceManagement.ts).

Adds to a session a lookup of the views and widgets that refer to a track,
and an action that hides the track in those views and closes those widgets.

## Methods

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="method-getreferringmultiple">**getReferringMultiple**</span><br><code>(trackIds: string[]) =&gt; Map&lt;string, ReferringNode[]&gt;</code> | Walk the tree once and map each requested trackId to the nodes holding a `types.reference` that resolves to it (a view's track entry, a config editor widget). The method matches track configs by trackId, not identity, so a frozen base and its hydrated MST node compare equal. `walk` skips a child nothing has read yet, so every node whose snapshot holds one of the trackIds is resolved first. |
| <span id="method-getreferring">**getReferring**</span><br><code>(trackId: string) =&gt; ReferringNode[]</code> | The nodes currently referring to `trackId` (see getReferringMultiple). |

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-dereferencetrack">**dereferenceTrack**</span><br><code>(trackId: string, referring: ReferringNode[]) =&gt; void</code> | Remove `trackId` from everything showing it and close any config editor widget open on it. A synteny track is hidden by its band, since the view's own `hideTrack` reaches only the first. Runs immediately: the walk that produced `referring` has finished, so mutating those views here is safe. |
