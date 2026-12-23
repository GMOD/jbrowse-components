import { getConf, setConf } from '@jbrowse/core/configuration'
import { clamp, getContainingTrack } from '@jbrowse/core/util'
import { addDisposer, types } from '@jbrowse/mobx-state-tree'
import { autorun } from 'mobx'

import { MIN_DISPLAY_HEIGHT } from './const.ts'

import type { TrackHeightConfigModel } from './trackHeightConfigSchemaFields.ts'

// What this mixin needs a composing display to be: the one slot it reads and
// writes, from the table that declares it. Not a
// `TConf extends { configuration: AnyConfigurationModel }` type parameter — a
// generic body is checked against the constraint, so however narrow the default
// is, `getConf(self, 'heigth')` still compiles.
export interface TrackHeightHost {
  configuration: TrackHeightConfigModel
}

const confNode = (self: object) => self as TrackHeightHost

const SUBPIXEL_OVERFLOW = 0.5

/**
 * #stateModel TrackHeightMixin
 * #category display
 * #crossCuttingMixin Internal vertical scroll. `scrollContentHeight` and `scrollViewportHeight` (both default 0 = doesn't scroll). Brings the derived `scrollableHeight`, the clamped `setScrollTop` and the autorun that re-clamps when content shrinks
 *
 * The `height` config slot stores the display height, so it survives a track
 * being unticked and reticked. Displays with an auto-fit mode override the
 * `height` getter.
 *
 * The mixin also owns the **internal vertical scroll** of every display that paints a
 * fixed canvas at `-scrollTop`: a display overrides the two height hooks, and
 * passes itself to `VerticalScrollbar` and the wheel hooks.
 */
export default function TrackHeightMixin() {
  return types
    .model({})
    .volatile(
      (): {
        scrollTop: number
        hostHeight: number | undefined
        fitHeight: number | undefined
        heightHeld: boolean
      } => ({
        /**
         * #volatile
         */
        scrollTop: 0,
        /**
         * #volatile
         * The height a host draws the display at where it is not the slot's: a
         * ring of the circular view sets its band. Never persisted.
         */
        hostHeight: undefined,
        /**
         * #volatile
         * The most the window fit lets the display draw at, unset while its own
         * height fits. Never persisted, so the slot keeps the height it asks for.
         */
        fitHeight: undefined,
        /**
         * #volatile
         * A height set by hand since the display opened, which the window fit
         * leaves alone.
         */
        heightHeld: false,
      }),
    )
    .views(self => ({
      /**
       * #getter
       * The height the `height` slot asks for, which a drag or a session sets.
       */
      get configuredHeight(): number {
        return getConf(confNode(self), 'height')
      },
    }))
    .views(self => ({
      /**
       * #getter
       * The height the display lays itself out in: its host's where one sets
       * it, else the slot's, no taller than the window fit allows.
       */
      get allottedHeight(): number {
        return (
          self.hostHeight ??
          Math.min(self.configuredHeight, self.fitHeight ?? Infinity)
        )
      },
      /**
       * #getter
       * Overridable hook: the height the display draws at with no window fit.
       * Undefined for one that sizes itself or that a host sizes, which the
       * fit then leaves alone. It must not read `fitHeight`, or the fit feeds
       * back on itself.
       */
      get unfittedHeight(): number | undefined {
        return self.hostHeight === undefined ? self.configuredHeight : undefined
      },
    }))
    .views(self => ({
      get height() {
        return self.allottedHeight
      },
      /**
       * #getter
       * True for the duration of a height drag on this track, whichever handle
       * is running it. A display whose row geometry is a function of the track
       * height restretches every row per animation frame, and can use this to
       * sit an expensive per-frame layer out of the drag (MAF's dense per-base
       * letter overlay is a Canvas2D pass that scales with rows x columns).
       *
       * The flag itself is the track's (`BaseTrackModel`), so the view brackets
       * a drag without needing the active display to have opted into this
       * mixin. This getter reads it so that a display that did opt in has
       * `self.resizing`.
       */
      get resizing() {
        return getContainingTrack(self).resizing
      },
      /**
       * #getter
       * Overridable hook: the height of the content that scrolls, in px.
       */
      get scrollContentHeight(): number {
        return 0
      },
      /**
       * #getter
       * Overridable hook: the height of the window it scrolls behind, in px.
       */
      get scrollViewportHeight(): number {
        return 0
      },
    }))
    .views(self => ({
      /**
       * #getter
       * How far the content scrolls. A sub-pixel overflow is 0: a fit mode that
       * divides the viewport across n rows multiplies back to a few ULPs over
       * it, and an extent of 1e-14px still draws a scrollbar and holds the
       * wheel away from the page.
       */
      get scrollableHeight(): number {
        const overflow = self.scrollContentHeight - self.scrollViewportHeight
        return overflow > SUBPIXEL_OVERFLOW ? overflow : 0
      },
    }))
    .actions(self => ({
      /**
       * #action
       */
      setScrollTop(scrollTop: number) {
        const next = clamp(scrollTop, 0, self.scrollableHeight)
        if (self.scrollTop !== next) {
          self.scrollTop = next
        }
      },
      /**
       * #action
       */
      setHostHeight(height: number | undefined) {
        self.hostHeight = height
      },
      /**
       * #action
       * Set by the view stack's window fit; undefined draws at the display's
       * own height.
       */
      setFitHeight(height: number | undefined) {
        self.fitHeight = height
      },
      /**
       * #action
       * Hand a height set by hand back to the window fit.
       */
      releaseHeight() {
        self.heightHeld = false
      },
      /**
       * #action
       */
      setHeight(displayHeight: number) {
        const height = Math.max(displayHeight, MIN_DISPLAY_HEIGHT)
        setConf(confNode(self), 'height', height)
        self.heightHeld = true
        self.fitHeight = undefined
        return height
      },
      /**
       * #action
       */
      resizeHeight(distance: number) {
        const oldHeight = self.height
        const newHeight = Math.max(oldHeight + distance, MIN_DISPLAY_HEIGHT)
        setConf(confNode(self), 'height', newHeight)
        self.heightHeld = true
        self.fitHeight = undefined
        return newHeight - oldHeight
      },
    }))
    .actions(self => ({
      /**
       * #action
       * Grow the track by the content it is hiding, for the resize handle's
       * double click. Goes through `resizeHeight` so grow mode's override
       * leaves grow first.
       */
      expandToContentHeight() {
        const hidden = self.scrollableHeight
        return hidden > 0 ? self.resizeHeight(hidden) : 0
      },
      afterAttach() {
        // No overflow container self-corrects a virtual scroll, so whatever
        // shrinks the extent below the offset is caught here.
        addDisposer(
          self,
          autorun(
            () => {
              const max = self.scrollableHeight
              if (self.scrollTop > max) {
                self.setScrollTop(max)
              }
            },
            { name: 'TrackHeightClampScroll' },
          ),
        )
      },
    }))
}
