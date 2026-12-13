---
id: snackbarmodel
title: SnackbarModel
description: "Adds notifications to a session: the snackbar messages on screen, and the error shown in the stack-trace dialog."
sidebar_label: Session -> SnackbarModel
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/core/src/ui/SnackbarModel.tsx).

Adds notifications to a session: the snackbar messages on screen, and the
error shown in the stack-trace dialog.

## Volatiles

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="volatile-snackbarmessages">**snackbarMessages**</span><br><code>IObservableArray&lt;SnackbarMessage&gt;</code> |  |
| <span id="volatile-errordialog">**errorDialog**</span><br><code>ErrorDialogState &#124; undefined</code> | the error currently shown in the stack-trace dialog. Kept off the dialog queue so it can stack on top of an already-open dialog (e.g. the one whose action raised the error) instead of waiting behind it |

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-snackbarmessageset">**snackbarMessageSet**</span><br><code>Map&lt;string, SnackbarMessage&gt;</code> |  |

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-notify">**notify**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(message, level?, action?) =&gt; void</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(message: string, level?: NotificationLevel, action?: SnackAction &#124; SnackAction[]) =&gt; void</code></pre></dialog></span> |  |
| <span id="action-notifyerror">**notifyError**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(errorMessage, error?, extra?, action?) =&gt; void</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(errorMessage: string, error?: unknown, extra?: unknown, action?: SnackAction) =&gt; void</code></pre></dialog></span> |  |
| <span id="action-seterrordialog">**setErrorDialog**</span><br><code>(state: ErrorDialogState &#124; undefined) =&gt; void</code> |  |
| <span id="action-pushsnackbarmessage">**pushSnackbarMessage**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(message, level?, actions?) =&gt; SnackbarMessage &#124; …</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(message: string, level?: NotificationLevel, actions?: SnackAction[]) =&gt; SnackbarMessage &#124; undefined</code></pre></dialog></span> |  |
| <span id="action-notifyprogress">**notifyProgress**</span><br><code>(message: string, actions?: SnackAction[]) =&gt; SnackbarMessage</code> | A toast for work that runs for a while, which stays until `removeSnackbarEntry` takes it down and draws the progress that `setSnackbarProgress` reports. It goes under the toasts already showing, so a notice is never hidden behind it. |
| <span id="action-setsnackbarprogress">**setSnackbarProgress**</span><br><code>(entry: SnackbarMessage, progress: SnackbarProgress) =&gt; void</code> |  |
| <span id="action-popsnackbarmessage">**popSnackbarMessage**</span><br><code>() =&gt; SnackbarMessage &#124; undefined</code> |  |
| <span id="action-removesnackbarmessage">**removeSnackbarMessage**</span><br><code>(message: string) =&gt; void</code> |  |
| <span id="action-removesnackbarentry">**removeSnackbarEntry**</span><br><code>(entry: SnackbarMessage &#124; undefined) =&gt; void</code> | removes this toast, not whichever toast last had its text |
