---
id: multipleviewssessionmixin
title: MultipleViewsSessionMixin
description: "Adds a list of views to a session, with actions to add, remove, replace and reorder them."
sidebar_label: Mixin -> MultipleViewsSessionMixin
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/product-core/src/Session/MultipleViews.ts).

Adds a list of views to a session, with actions to add, remove, replace and
reorder them.

Each section ends with the members a composed model contributes, linked to the page that documents them.

## Properties

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="property-views">**views**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(BaseViewModel &amp; Pick&lt;…&gt;)[]</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(<a href="../baseviewmodel">BaseViewModel</a> &amp; Pick&lt;AbstractViewModel, "assemblyNames" &#124; "regionHost" &#124; "trackContainerFor" &#124; "trackContainers" &#124; "type"&gt;)[]</code></pre></dialog></span> |  |
| <span id="property-stickyviewheaders">**stickyViewHeaders**</span><br><code>boolean</code> · default <code>localStorageGetBoolean('stickyViewHeaders', true)</code> |  |

<details class="inherited-members" data-pagefind-ignore>
<summary>11 inherited properties from 2 models</summary>

From [DrawerWidgetSessionMixin](../drawerwidgetsessionmixin): <span id="property-drawerposition">[`drawerPosition`](../drawerwidgetsessionmixin#property-drawerposition)</span>, <span id="property-drawerwidth">[`drawerWidth`](../drawerwidgetsessionmixin#property-drawerwidth)</span>, <span id="property-widgets">[`widgets`](../drawerwidgetsessionmixin#property-widgets)</span>, <span id="property-activewidgets">[`activeWidgets`](../drawerwidgetsessionmixin#property-activewidgets)</span>, <span id="property-minimized">[`minimized`](../drawerwidgetsessionmixin#property-minimized)</span>

From [BaseSessionModel](../basesessionmodel): <span id="property-id">[`id`](../basesessionmodel#property-id)</span>, <span id="property-name">[`name`](../basesessionmodel#property-name)</span>, <span id="property-focusedviewid">[`focusedViewId`](../basesessionmodel#property-focusedviewid)</span>, <span id="property-highlights">[`highlights`](../basesessionmodel#property-highlights)</span>, <span id="property-highlightbands">[`highlightBands`](../basesessionmodel#property-highlightbands)</span>, <span id="property-heldformissingplugins">[`heldForMissingPlugins`](../basesessionmodel#property-heldformissingplugins)</span>

</details>

## Volatiles

<details class="inherited-members" data-pagefind-ignore open>
<summary>9 inherited volatiles from 3 models</summary>

From [DrawerWidgetSessionMixin](../drawerwidgetsessionmixin): <span id="volatile-poppedout">[`poppedOut`](../drawerwidgetsessionmixin#volatile-poppedout)</span>, <span id="volatile-modalwidgets">[`modalWidgets`](../drawerwidgetsessionmixin#volatile-modalwidgets)</span>

From [BaseSessionModel](../basesessionmodel): <span id="volatile-selection">[`selection`](../basesessionmodel#volatile-selection)</span>, <span id="volatile-selectiontrackid">[`selectionTrackId`](../basesessionmodel#volatile-selectiontrackid)</span>, <span id="volatile-hovered">[`hovered`](../basesessionmodel#volatile-hovered)</span>, <span id="volatile-queueofdialogs">[`queueOfDialogs`](../basesessionmodel#volatile-queueofdialogs)</span>, <span id="volatile-preferencesoverrides">[`preferencesOverrides`](../basesessionmodel#volatile-preferencesoverrides)</span>

From [SnackbarModel](../snackbarmodel): <span id="volatile-snackbarmessages">[`snackbarMessages`](../snackbarmodel#volatile-snackbarmessages)</span>, <span id="volatile-errordialog">[`errorDialog`](../snackbarmodel#volatile-errordialog)</span>

</details>

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-launchingviewids">**launchingViewIds**</span><br><code>string[]</code> | the views still opening what they were launched on, themselves or in a row of theirs, whose writes the undo history takes as part of the launch |
| <span id="getter-launchesfailed">**launchesFailed**</span><br><code>boolean</code> | whether every view still launching has failed. One whose genome is still being fetched can report an error meanwhile, so none has while a connection loads. |

<details class="inherited-members" data-pagefind-ignore>
<summary>19 inherited getters from 3 models</summary>

From [DrawerWidgetSessionMixin](../drawerwidgetsessionmixin): <span id="getter-visiblewidget">[`visibleWidget`](../drawerwidgetsessionmixin#getter-visiblewidget)</span>, <span id="getter-drawervisible">[`drawerVisible`](../drawerwidgetsessionmixin#getter-drawervisible)</span>, <span id="getter-effectivedrawerwidth">[`effectiveDrawerWidth`](../drawerwidgetsessionmixin#getter-effectivedrawerwidth)</span>, <span id="getter-modalwidgetvisible">[`modalWidgetVisible`](../drawerwidgetsessionmixin#getter-modalwidgetvisible)</span>

From [BaseSessionModel](../basesessionmodel): <span id="getter-root">[`root`](../basesessionmodel#getter-root)</span>, <span id="getter-highlightsvisible">[`highlightsVisible`](../basesessionmodel#getter-highlightsvisible)</span>, <span id="getter-highlightlabelsvisible">[`highlightLabelsVisible`](../basesessionmodel#getter-highlightlabelsvisible)</span>, <span id="getter-jbrowse">[`jbrowse`](../basesessionmodel#getter-jbrowse)</span>, <span id="getter-rpcmanager">[`rpcManager`](../basesessionmodel#getter-rpcmanager)</span>, <span id="getter-configuration">[`configuration`](../basesessionmodel#getter-configuration)</span>, <span id="getter-adminmode">[`adminMode`](../basesessionmodel#getter-adminmode)</span>, <span id="getter-textsearchmanager">[`textSearchManager`](../basesessionmodel#getter-textsearchmanager)</span>, <span id="getter-assemblies">[`assemblies`](../basesessionmodel#getter-assemblies)</span>, <span id="getter-dialogcomponent">[`DialogComponent`](../basesessionmodel#getter-dialogcomponent)</span>, <span id="getter-dialogprops">[`DialogProps`](../basesessionmodel#getter-dialogprops)</span>, <span id="getter-animationmode">[`animationMode`](../basesessionmodel#getter-animationmode)</span>, <span id="getter-scrollzoom">[`scrollZoom`](../basesessionmodel#getter-scrollzoom)</span>, <span id="getter-numbergrouping">[`numberGrouping`](../basesessionmodel#getter-numbergrouping)</span>

From [SnackbarModel](../snackbarmodel): <span id="getter-snackbarmessageset">[`snackbarMessageSet`](../snackbarmodel#getter-snackbarmessageset)</span>

</details>

## Methods

<details class="inherited-members" data-pagefind-ignore open>
<summary>3 inherited methods from one model</summary>

From [BaseSessionModel](../basesessionmodel): <span id="method-getpreferencedefault">[`getPreferenceDefault`](../basesessionmodel#method-getpreferencedefault)</span>, <span id="method-getpreference">[`getPreference`](../basesessionmodel#method-getpreference)</span>, <span id="method-getpreferencechanges">[`getPreferenceChanges`](../basesessionmodel#method-getpreferencechanges)</span>

</details>

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-moveviewdown">**moveViewDown**</span><br><code>(id: string, scopeIds?: string[]) =&gt; void</code> |  |
| <span id="action-moveviewup">**moveViewUp**</span><br><code>(id: string, scopeIds?: string[]) =&gt; void</code> |  |
| <span id="action-moveviewtotop">**moveViewToTop**</span><br><code>(id: string, scopeIds?: string[]) =&gt; void</code> |  |
| <span id="action-moveviewtobottom">**moveViewToBottom**</span><br><code>(id: string, scopeIds?: string[]) =&gt; void</code> |  |
| <span id="action-orderviews">**orderViews**</span><br><code>(ids: string[]) =&gt; void</code> | Put the named views into the given relative order, leaving unnamed views in their slots.<br><br>`session.views` is the one ordering, so this is how a channel that states an order in some other vocabulary gets it applied: a session spec's `layout` names views per panel, top to bottom, and this applies that order. The panel assignment array holds membership only. |
| <span id="action-addview">**addView**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(typeName, initialState?) =&gt; ViewModelOf&lt;…&gt;</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>&lt;N extends string&gt;(typeName: N, initialState?: ViewSnapshotInput&lt;N&gt;) =&gt; ViewModelOf&lt;N&gt;</code></pre></dialog></span> | Requires the view type's state model to be loaded; for a lazily registered type use `launchView`. Throws when `initialState` has the `id` of a view already open. |
| <span id="action-replaceview">**replaceView**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(view, typeName, initialState?) =&gt; BaseViewModel &amp; Pick&lt;…&gt;</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>&lt;N extends string&gt;(view: IBaseViewModel, typeName: N, initialState?: ViewSnapshotInput&lt;N&gt;) =&gt; <a href="../baseviewmodel">BaseViewModel</a> &amp; Pick&lt;AbstractViewModel, "assemblyNames" &#124; "regionHost" &#124; "trackContainerFor" &#124; "trackContainers" &#124; "type"&gt;</code></pre></dialog></span> | swap `view` for a new view of `typeName`, in the slot it occupied.<br><br>The launchers that build a view of a different type out of one you are already looking at — launch synteny view, read-vs-ref, split view — otherwise append, leaving the source view above the thing it produced and a stack of two views showing the same locus. This is the "replace" half of that offer, and a slot swap rather than remove-then-add so the new view lands where the reader was looking instead of at the bottom of the session.<br><br>A launcher whose result is the same type as its source does not come here and should not: collapse introns offers "Replace current view" by navigating the view it was invoked on, which keeps the view's identity and so lets its snackbar offer an Undo; a swapped-in new node has no earlier view to undo onto.<br><br>The slot is `session.views`, the order views render in (a tab's `viewIds` says which tab a view is in, not where in it), so the swap puts the new view in place.<br><br>Which panel the view joins is a separate question this does not answer: the new view starts in no tab, and `homeUnassignedViews` puts it in the active panel — the same panel only when the replaced view was in the active one. In practice it is, since clicking into a view activates its panel, and the launch that offers a replace is a click on that that view's menu. |
| <span id="action-removeview">**removeView**</span><br><code>(view: IBaseViewModel) =&gt; void</code> |  |
| <span id="action-takeoutviewsmissingfrom">**takeOutViewsMissingFrom**</span><br><code>(snapshot: unknown) =&gt; void</code> | Take out every view the given session snapshot will not keep, before a whole-tree `applySnapshot` destroys it where it stands.<br><br>Undo and redo are `applySnapshot` on the session (`core/util/TimeTraveller`, which calls this), and every view carries an `ElementId` — so MST reconciles by identifier and destroys what the target lacks, inside the action, with the components still mounted. The restored view is repainted first, so its display is not read while out of sync.<br><br>A view that is present but has changed `type` is destroyed by that same reconciliation (`areSame` runs the type's `is()` before its id check), so identity here is the pair, not the id.<br><br>**Views, and deliberately not what is under them.** A track or a display the snapshot drops is still destroyed in place, which is no worse than the other removal paths: `hideTrackGeneric` is a plain `tracks.remove` and measures louder (5 reads to undo's 4). Detaching one would be worse than the destroy it replaced — a detached display is a live root, and `getContainingView` walks parents and throws when the walk finds no view, where a dead node only warns. At or above the view is the only place that walk still ends, which is why ADR-069's rule stops there. |
| <span id="action-setstickyviewheaders">**setStickyViewHeaders**</span><br><code>(sticky: boolean) =&gt; void</code> |  |
| <span id="action-setuseworkspaces">**setUseWorkspaces**</span><br><code>(_useWorkspaces?: boolean) =&gt; void</code> | Does nothing: the workspace is always on. Kept because published protein3d and msaview bundles call it after placing a view. |
| <span id="action-launchview">**launchView**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(typeName, initialState?) =&gt; Promise&lt;…&gt;</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>&lt;N extends string&gt;(typeName: N, initialState?: ViewSnapshotInput&lt;N&gt;) =&gt; Promise&lt;ViewModelOf&lt;N&gt;&gt;</code></pre></dialog></span> | `addView` for view types whose state model may be lazily loaded. The view is not in `session.views` until the promise resolves. `getViewType` first so an unknown type name fails by that name; the snapshot walk skips unregistered names and covers the displays of the tracks a launch opens with. |

<details class="inherited-members" data-pagefind-ignore>
<summary>43 inherited actions from 3 models</summary>

From [DrawerWidgetSessionMixin](../drawerwidgetsessionmixin): <span id="action-setdrawerposition">[`setDrawerPosition`](../drawerwidgetsessionmixin#action-setdrawerposition)</span>, <span id="action-updatedrawerwidth">[`updateDrawerWidth`](../drawerwidgetsessionmixin#action-updatedrawerwidth)</span>, <span id="action-resizedrawer">[`resizeDrawer`](../drawerwidgetsessionmixin#action-resizedrawer)</span>, <span id="action-addwidget">[`addWidget`](../drawerwidgetsessionmixin#action-addwidget)</span>, <span id="action-showwidget">[`showWidget`](../drawerwidgetsessionmixin#action-showwidget)</span>, <span id="action-hidewidget">[`hideWidget`](../drawerwidgetsessionmixin#action-hidewidget)</span>, <span id="action-restorewidgets">[`restoreWidgets`](../drawerwidgetsessionmixin#action-restorewidgets)</span>, <span id="action-minimizewidgetdrawer">[`minimizeWidgetDrawer`](../drawerwidgetsessionmixin#action-minimizewidgetdrawer)</span>, <span id="action-showwidgetdrawer">[`showWidgetDrawer`](../drawerwidgetsessionmixin#action-showwidgetdrawer)</span>, <span id="action-popoutwidget">[`popoutWidget`](../drawerwidgetsessionmixin#action-popoutwidget)</span>, <span id="action-returnwidgettodrawer">[`returnWidgetToDrawer`](../drawerwidgetsessionmixin#action-returnwidgettodrawer)</span>, <span id="action-setmodalwidgets">[`setModalWidgets`](../drawerwidgetsessionmixin#action-setmodalwidgets)</span>, <span id="action-hideallwidgets">[`hideAllWidgets`](../drawerwidgetsessionmixin#action-hideallwidgets)</span>, <span id="action-closemodalwidget">[`closeModalWidget`](../drawerwidgetsessionmixin#action-closemodalwidget)</span>, <span id="action-openwidget">[`openWidget`](../drawerwidgetsessionmixin#action-openwidget)</span>, <span id="action-editconfiguration">[`editConfiguration`](../drawerwidgetsessionmixin#action-editconfiguration)</span>

From [BaseSessionModel](../basesessionmodel): <span id="action-setselection">[`setSelection`](../basesessionmodel#action-setselection)</span>, <span id="action-clearselection">[`clearSelection`](../basesessionmodel#action-clearselection)</span>, <span id="action-sethovered">[`setHovered`](../basesessionmodel#action-sethovered)</span>, <span id="action-sethighlightsvisible">[`setHighlightsVisible`](../basesessionmodel#action-sethighlightsvisible)</span>, <span id="action-sethighlightlabelsvisible">[`setHighlightLabelsVisible`](../basesessionmodel#action-sethighlightlabelsvisible)</span>, <span id="action-addhighlight">[`addHighlight`](../basesessionmodel#action-addhighlight)</span>, <span id="action-removehighlight">[`removeHighlight`](../basesessionmodel#action-removehighlight)</span>, <span id="action-updatehighlight">[`updateHighlight`](../basesessionmodel#action-updatehighlight)</span>, <span id="action-sethighlights">[`setHighlights`](../basesessionmodel#action-sethighlights)</span>, <span id="action-setpreferenceoverride">[`setPreferenceOverride`](../basesessionmodel#action-setpreferenceoverride)</span>, <span id="action-clearpreferenceoverrides">[`clearPreferenceOverrides`](../basesessionmodel#action-clearpreferenceoverrides)</span>, <span id="action-clearpreferenceoverride">[`clearPreferenceOverride`](../basesessionmodel#action-clearpreferenceoverride)</span>, <span id="action-setscrollzoom">[`setScrollZoom`](../basesessionmodel#action-setscrollzoom)</span>, <span id="action-setname">[`setName`](../basesessionmodel#action-setname)</span>, <span id="action-setfocusedviewid">[`setFocusedViewId`](../basesessionmodel#action-setfocusedviewid)</span>, <span id="action-removeactivedialog">[`removeActiveDialog`](../basesessionmodel#action-removeactivedialog)</span>, <span id="action-queuedialog">[`queueDialog`](../basesessionmodel#action-queuedialog)</span>, <span id="action-removedialog">[`removeDialog`](../basesessionmodel#action-removedialog)</span>

From [SnackbarModel](../snackbarmodel): <span id="action-notify">[`notify`](../snackbarmodel#action-notify)</span>, <span id="action-notifyerror">[`notifyError`](../snackbarmodel#action-notifyerror)</span>, <span id="action-seterrordialog">[`setErrorDialog`](../snackbarmodel#action-seterrordialog)</span>, <span id="action-pushsnackbarmessage">[`pushSnackbarMessage`](../snackbarmodel#action-pushsnackbarmessage)</span>, <span id="action-notifyprogress">[`notifyProgress`](../snackbarmodel#action-notifyprogress)</span>, <span id="action-setsnackbarprogress">[`setSnackbarProgress`](../snackbarmodel#action-setsnackbarprogress)</span>, <span id="action-popsnackbarmessage">[`popSnackbarMessage`](../snackbarmodel#action-popsnackbarmessage)</span>, <span id="action-removesnackbarmessage">[`removeSnackbarMessage`](../snackbarmodel#action-removesnackbarmessage)</span>, <span id="action-removesnackbarentry">[`removeSnackbarEntry`](../snackbarmodel#action-removesnackbarentry)</span>

</details>
