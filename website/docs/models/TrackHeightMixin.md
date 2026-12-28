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
`height` getter. The panels of a breakpoint split view show one track at
several places, so a height set on one is held there, as `panelHeight`, and
goes when the panel closes the track.

The mixin also owns the **internal vertical scroll** of every display that paints a
fixed canvas at `-scrollTop`: a display overrides the two height hooks, and
passes itself to `VerticalScrollbar` and the wheel hooks.

## Properties

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="property-panelheight">**panelHeight**</span><br><code>number &#124; undefined</code> | The height set on this panel of a breakpoint split view, by a drag, a launch or `applyDisplaySettings`. Unset, the panel takes the height the track was configured with. Every other view takes the `height` slot, which they share. |

## Volatiles

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="volatile-scrolltop">**scrollTop**</span><br><code>number</code> |  |
| <span id="volatile-hostheight">**hostHeight**</span><br><code>number &#124; undefined</code> | The height a host draws the display at where it is not the slot's: a ring of the circular view sets its band. Never persisted. |

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-heldpanelheight">**heldPanelHeight**</span><br><code>number &#124; undefined</code> | The `panelHeight` in force: none outside a breakpoint split view, where a height written goes to the slot. |
| <span id="getter-configuredheight">**configuredHeight**</span><br><code>number</code> | The height the `height` slot asks for, which a drag or a session sets. A display whose slot has no default overrides it. |
| <span id="getter-requestedheight">**requestedHeight**</span><br><code>number &#124; undefined</code> | The height somebody asked this display for: its panel's, else the slot's (`statedHeight`). Undefined where nobody has, on a display that then sizes itself. |
| <span id="getter-allottedheight">**allottedHeight**</span><br><code>number</code> | The height the display lays itself out in: its host's where one sets it, else its panel's, else the slot's. |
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
| <span id="action-setpanelheight">**setPanelHeight**</span><br><code>(height: number &#124; undefined) =&gt; void</code> | Undefined returns the panel to the `height` slot. |
| <span id="action-setheight">**setHeight**</span><br><code>(displayHeight: number) =&gt; number</code> |  |
| <span id="action-resizeheight">**resizeHeight**</span><br><code>(distance: number) =&gt; number</code> |  |
| <span id="action-applydisplaysettings">**applyDisplaySettings**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>(settings: Record&lt;…&gt;, options?: {…}) =&gt; SettingsReport</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>(settings: Record&lt;string, unknown&gt;, options?: { allowSetters?: boolean; }) =&gt; SettingsReport</code></pre></dialog></span> | `BaseDisplay`'s, with `height` going to the panel in a breakpoint split view, and `null` clearing it there. |
| <span id="action-expandtocontentheight">**expandToContentHeight**</span><br><code>() =&gt; number</code> | Grow the track by the content it is hiding, for the resize handle's double click. Goes through `resizeHeight` so grow mode's override leaves grow first. |
