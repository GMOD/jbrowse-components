---
id: trianglematrixmixin
title: TriangleMatrixMixin
description: "A matrix drawn as a triangle over the view's axis (Hi-C, LD): the fetched payload (rpcData), the canvas box (canvasWidth, matrixHeight under the matrixTop hook), the rotate-and-squash transform and…"
sidebar_label: Mixin -> TriangleMatrixMixin
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/display-kit/src/TriangleMatrixMixin.ts).

A matrix drawn as a triangle over the view's axis (Hi-C, LD): the fetched payload (`rpcData`), the canvas box (`canvasWidth`, `matrixHeight` under the `matrixTop` hook), the rotate-and-squash transform and its inverse (`cellToScreen`, `screenToCell`), the frame the marks read (`triangleFrame`), the one-cell region map and canvas-wide block the mark backend draws (`matrixRegions`, `matrixBlocks`), and the `heightMode` slot. Composes after `TrackHeightMixin`, `GlobalFetchMixin` and `LegendMixin`

## Volatiles

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="volatile-rpcdata">**rpcData**</span><br><code>D &#124; null</code> |  |

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-viewportempty">**viewportEmpty**</span><br><code>boolean</code> | `GlobalFetchMixin`'s, over the track's own genomes: with none on screen there is no matrix to fetch, so nothing to wait for. |
| <span id="getter-heightmode">**heightMode**</span><br><code>"fit" &#124; "fixed"</code> |  |
| <span id="getter-matrixtop">**matrixTop**</span><br><code>number</code> | Overridable hook (default 0): px reserved above the matrix. |
| <span id="getter-depthfraction">**depthFraction**</span><br><code>number</code> | Overridable hook (default 1): the share of the full triangle's depth the payload reaches, which a banded matrix sets below 1 so fit mode stretches its strip over the display. |
| <span id="getter-canvaswidth">**canvasWidth**</span><br><code>number</code> | The canvas spans the scrolled content, boundary padding included. |
| <span id="getter-viewtransform">**viewTransform**</span><br><code>{ viewScale: number; viewOffsetX: number; }</code> |  |
| <span id="getter-matrixregions">**matrixRegions**</span><br><code>ReadonlyMap&lt;number, D&gt;</code> | The one payload under key 0, absent until the fetch lands. An empty matrix keeps the key: the cleared canvas is its picture. |
| <span id="getter-matrixheight">**matrixHeight**</span><br><code>number</code> |  |
| <span id="getter-matrixblocks">**matrixBlocks**</span><br><code>RenderBlock[]</code> |  |
| <span id="getter-yscalar">**yScalar**</span><br><code>number</code> | The squash takes the content's base, without the boundary padding a scroll past either end adds. |
| <span id="getter-triangletransform">**triangleTransform**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>{ yScalar: number; yOffsetPx: number; viewScale: number; … }</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{ yScalar: number; yOffsetPx: number; viewScale: number; viewOffsetX: number; }</code></pre></dialog></span> |  |
| <span id="getter-triangleframe">**triangleFrame**</span><br><code>TriangleFrame</code> |  |

## Methods

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="method-trackblocks">**trackBlocks**</span><br><code>(blocks: ContentBlock[]) =&gt; ContentBlock[]</code> | The blocks of `blocks` on the first of them the track is on, which the matrix is fetched over: a request is about one genome, and a view can show more. |
| <span id="method-celltoscreen">**cellToScreen**</span><br><code>(x: number, y: number) =&gt; { x: number; y: number; }</code> | Pre-rotation cell coordinates to display px. |
| <span id="method-screentocell">**screenToCell**</span><br><code>(x: number, y: number) =&gt; { x: number; y: number; }</code> | The exact inverse of `cellToScreen`. |

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-setrpcdata">**setRpcData**</span><br><code>(data: D) =&gt; void</code> |  |
| <span id="action-cleardisplayspecificdata">**clearDisplaySpecificData**</span><br><code>() =&gt; void</code> | `GlobalFetchMixin`'s hook: the matrix is placed from its `originBp`, a position along the displayed regions, so it goes when they change. |
| <span id="action-setheightmode">**setHeightMode**</span><br><code>(mode: "fit" &#124; "fixed") =&gt; void</code> |  |
