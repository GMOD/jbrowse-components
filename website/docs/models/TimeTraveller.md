---
id: timetraveller
title: TimeTraveller
description: "Undo/redo history for a target state-tree node: records snapshots as it changes and exposes canUndo/canRedo with undo/redo actions."
sidebar_label: General -> TimeTraveller
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/core/src/util/TimeTraveller.ts).

Undo/redo history for a target state-tree node: records snapshots as it
changes and exposes canUndo/canRedo with undo/redo actions.

## Properties

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="property-undoidx">**undoIdx**</span><br><code>number</code> · default <code>-1</code> |  |
| <span id="property-targetpath">**targetPath**</span><br><code>string</code> · default <code>''</code> |  |

## Volatiles

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="volatile-history">**history**</span><br><code>unknown[]</code> |  |
| <span id="volatile-changes">**changes**</span><br><code>HistoryChange[]</code> |  |
| <span id="volatile-nottrackingundo">**notTrackingUndo**</span><br><code>boolean</code> |  |
| <span id="volatile-haspendingrecord">**hasPendingRecord**</span><br><code>boolean</code> |  |

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-canundo">**canUndo**</span><br><code>boolean</code> |  |
| <span id="getter-canredo">**canRedo**</span><br><code>boolean</code> |  |

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-sethaspendingrecord">**setHasPendingRecord**</span><br><code>(value: boolean) =&gt; void</code> |  |
| <span id="action-flushpendingrecord">**flushPendingRecord**</span><br><code>() =&gt; void</code> |  |
| <span id="action-stoptrackingundo">**stopTrackingUndo**</span><br><code>() =&gt; void</code> |  |
| <span id="action-resumetrackingundo">**resumeTrackingUndo**</span><br><code>() =&gt; void</code> |  |
| <span id="action-addundostate">**addUndoState**</span><br><code>(snapshot: unknown, change?: HistoryChange) =&gt; void</code> |  |
| <span id="action-record">**record**</span><br><code>(step: HistoryStep) =&gt; void</code> | Make `step`'s change now, as one history entry of its own, whose undo and redo replay the step before applying the target's snapshot. |
| <span id="action-amend">**amend**</span><br><code>(write: () =&gt; void) =&gt; void</code> | Make `write` part of the state the history already holds, or of the edit about to be recorded, and never an entry of its own. |
| <span id="action-initialize">**initialize**</span><br><code>() =&gt; void</code> | Start recording history for the target store. Runs again whenever the root replaces the session node, so it must be idempotent: it disposes the previous registration and resets the history, because `history` is volatile while `undoIdx` is a persisted prop, and old session snapshots kept would let undo apply them to the new session. |
| <span id="action-undo">**undo**</span><br><code>() =&gt; void</code> |  |
| <span id="action-redo">**redo**</span><br><code>() =&gt; void</code> |  |
