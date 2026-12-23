---
id: trackheightmixin
title: TrackHeightMixin
description: "Internal vertical scroll. scrollContentHeight and scrollViewportHeight (both default 0 = doesn't scroll)."
sidebar_label: Mixin -> TrackHeightMixin
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Built into JBrowse core. [View source](https://github.com/GMOD/jbrowse-components/blob/main/packages/display-kit/src/TrackHeightMixin.tsx).

Internal vertical scroll. `scrollContentHeight` and `scrollViewportHeight` (both default 0 = doesn't scroll). Brings the derived `scrollableHeight`, the clamped `setScrollTop` and the autorun that re-clamps when content shrinks

The `height` config slot stores the display height, so it survives a track
being unticked and reticked. Displays with an auto-fit mode override the
`height` getter.

The mixin also owns the **internal vertical scroll** of every display that paints a
fixed canvas at `-scrollTop`: a display overrides the two height hooks, and
passes itself to `VerticalScrollbar` and the wheel hooks.

## Volatiles

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="volatile-scrolltop">**scrollTop**</span><br><code>number</code> |  |
| <span id="volatile-hostheight">**hostHeight**</span><br><code>number &#124; undefined</code> | The height a host draws the display at where it is not the slot's: a ring of the circular view sets its band. Never persisted. |
| <span id="volatile-fitheight">**fitHeight**</span><br><code>number &#124; undefined</code> | The most the window fit lets the display draw at, unset while its own height fits. Never persisted, so the slot keeps the height it asks for. |
| <span id="volatile-heightheld">**heightHeld**</span><br><code>boolean</code> | A height set by hand since the display opened, which the window fit leaves alone. |

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-configuredheight">**configuredHeight**</span><br><code>number</code> | The height the `height` slot asks for, which a drag or a session sets. |
| <span id="getter-allottedheight">**allottedHeight**</span><br><code>number</code> | The height the display lays itself out in: its host's where one sets it, else the slot's, no taller than the window fit allows. |
| <span id="getter-unfittedheight">**unfittedHeight**</span><br><code>number &#124; undefined</code> | Overridable hook: the height the display draws at with no window fit. Undefined for one that sizes itself or that a host sizes, which the fit then leaves alone. It must not read `fitHeight`, or the fit feeds back on itself. |
| <span id="getter-height">**height**</span><br><code>number</code> |  |
| <span id="getter-resizing">**resizing**</span><br><code>boolean</code> | True for the duration of a height drag on this track, whichever handle is running it. A display whose row geometry is a function of the track height restretches every row per animation frame, and can use this to sit an expensive per-frame layer out of the drag (MAF's dense per-base letter overlay is a Canvas2D pass that scales with rows x columns).<br><br>The flag itself is the track's (`BaseTrackModel`), so the view brackets a drag without needing the active display to have opted into this mixin. This getter reads it so that a display that did opt in has `self.resizing`. |
| <span id="getter-scrollcontentheight">**scrollContentHeight**</span><br><code>number</code> | Overridable hook: the height of the content that scrolls, in px. |
| <span id="getter-scrollviewportheight">**scrollViewportHeight**</span><br><code>number</code> | Overridable hook: the height of the window it scrolls behind, in px. |
| <span id="getter-scrollableheight">**scrollableHeight**</span><br><code>number</code> | How far the content scrolls. A sub-pixel overflow is 0: a fit mode that divides the viewport across n rows multiplies back to a few ULPs over it, and an extent of 1e-14px still draws a scrollbar and holds the wheel away from the page. |

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-setscrolltop">**setScrollTop**</span><br><code>(scrollTop: number) =&gt; void</code> |  |
| <span id="action-sethostheight">**setHostHeight**</span><br><code>(height: number &#124; undefined) =&gt; void</code> |  |
| <span id="action-setfitheight">**setFitHeight**</span><br><code>(height: number &#124; undefined) =&gt; void</code> | Set by the view stack's window fit; undefined draws at the display's own height. |
| <span id="action-releaseheight">**releaseHeight**</span><br><code>() =&gt; void</code> | Hand a height set by hand back to the window fit. |
| <span id="action-setheight">**setHeight**</span><br><code>(displayHeight: number) =&gt; number</code> |  |
| <span id="action-resizeheight">**resizeHeight**</span><br><code>(distance: number) =&gt; number</code> |  |
| <span id="action-expandtocontentheight">**expandToContentHeight**</span><br><code>() =&gt; number</code> | Grow the track by the content it is hiding, for the resize handle's double click. Goes through `resizeHeight` so grow mode's override leaves grow first. |
