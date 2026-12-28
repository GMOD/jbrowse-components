import {
  getConf,
  getSlotDefinition,
  setConf,
} from '@jbrowse/core/configuration'
import { clamp, getContainingTrack } from '@jbrowse/core/util'
import { baseDisplayConfig } from '@jbrowse/core/util/baseDisplayConfig'
import { addDisposer, types } from '@jbrowse/mobx-state-tree'
import { autorun } from 'mobx'

import { MIN_DISPLAY_HEIGHT } from './const.ts'
import { inJunctionReadingView } from './foundationView.ts'

import type { TrackHeightConfigModel } from './trackHeightConfigSchemaFields.ts'
import type { AnyConfigurationModel } from '@jbrowse/core/configuration'
import type { SettingsReport } from '@jbrowse/core/util/tracks'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

// What this mixin needs a composing display to be: the one slot it reads and
// writes, from the table that declares it. Not a
// `TConf extends { configuration: AnyConfigurationModel }` type parameter — a
// generic body is checked against the constraint, so however narrow the default
// is, `getConf(self, 'heigth')` still compiles.
export interface TrackHeightHost extends IStateTreeNode {
  configuration: TrackHeightConfigModel
}

const confNode = (self: IStateTreeNode) => self as TrackHeightHost

// `BaseDisplay`'s, which every display composes ahead of this mixin and a
// static host leaves out.
interface SettingsHost {
  applyDisplaySettings: (
    settings: Record<string, unknown>,
    options?: { allowSetters?: boolean },
  ) => SettingsReport
}

/**
 * The `height` slot as a display takes it: with the session's edits, except in
 * a breakpoint split view, which takes the height the track was configured
 * with. A height dragged in another view was for the place that view shows.
 * Undefined where the slot has no default and nothing states one.
 */
export function statedHeight(
  self: IStateTreeNode & { configuration: AnyConfigurationModel },
): number | undefined {
  const base = inJunctionReadingView(self) ? baseDisplayConfig(self) : {}
  // a track holding its config inline has no base
  const height: unknown =
    'displayId' in base
      ? (base.height ??
        getSlotDefinition(self.configuration, 'height').defaultValue)
      : getConf(self, 'height')
  return typeof height === 'number' ? height : undefined
}

const SUBPIXEL_OVERFLOW = 0.5

/**
 * #stateModel TrackHeightMixin
 * #category display
 * #crossCuttingMixin Internal vertical scroll. `scrollContentHeight` and `scrollViewportHeight` (both default 0 = doesn't scroll). Brings the derived `scrollableHeight`, the clamped `setScrollTop` and the autorun that re-clamps when content shrinks
 *
 * The `height` config slot stores the display height, so it survives a track
 * being unticked and reticked. Displays with an auto-fit mode override the
 * `height` getter. The panels of a breakpoint split view show one track at
 * several places, so a height set on one is held there, as `panelHeight`, and
 * goes when the panel closes the track.
 *
 * The mixin also owns the **internal vertical scroll** of every display that paints a
 * fixed canvas at `-scrollTop`: a display overrides the two height hooks, and
 * passes itself to `VerticalScrollbar` and the wheel hooks.
 */
export default function TrackHeightMixin() {
  return types
    .model({
      /**
       * #property
       * The height set on this panel of a breakpoint split view, by a drag, a
       * launch or `applyDisplaySettings`. Unset, the panel takes the height the
       * track was configured with. Every other view takes the `height` slot,
       * which they share.
       */
      panelHeight: types.maybe(types.number),
    })
    .volatile((): { scrollTop: number; hostHeight: number | undefined } => ({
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
    }))
    .views(self => ({
      /**
       * #getter
       * The `panelHeight` in force: none outside a breakpoint split view, where
       * a height written goes to the slot.
       */
      get heldPanelHeight(): number | undefined {
        return self.panelHeight !== undefined && inJunctionReadingView(self)
          ? self.panelHeight
          : undefined
      },
      /**
       * #getter
       * The height the `height` slot asks for, which a drag or a session sets.
       * A display whose slot has no default overrides it.
       */
      get configuredHeight(): number {
        return statedHeight(confNode(self)) ?? MIN_DISPLAY_HEIGHT
      },
    }))
    .views(self => ({
      /**
       * #getter
       * The height somebody asked this display for: its panel's, else the
       * slot's (`statedHeight`). Undefined where nobody has, on a display
       * that then sizes itself.
       */
      get requestedHeight(): number | undefined {
        return self.heldPanelHeight ?? statedHeight(confNode(self))
      },
      /**
       * #getter
       * The height the display lays itself out in: its host's where one sets
       * it, else its panel's, else the slot's.
       */
      get allottedHeight(): number {
        return self.hostHeight ?? self.heldPanelHeight ?? self.configuredHeight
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
       * Undefined returns the panel to the `height` slot.
       */
      setPanelHeight(height: number | undefined) {
        self.panelHeight = height
      },
    }))
    .actions(self => ({
      /**
       * #action
       */
      setHeight(displayHeight: number) {
        const height = Math.max(displayHeight, MIN_DISPLAY_HEIGHT)
        if (inJunctionReadingView(self)) {
          self.setPanelHeight(height)
        } else {
          setConf(confNode(self), 'height', height)
        }
        return height
      },
    }))
    .actions(self => ({
      /**
       * #action
       */
      resizeHeight(distance: number) {
        const oldHeight = self.height
        return self.setHeight(oldHeight + distance) - oldHeight
      },
    }))
    .actions(self => {
      const superApply = (self as unknown as SettingsHost).applyDisplaySettings
      return {
        /**
         * #action
         * `BaseDisplay`'s, with `height` going to the panel in a breakpoint
         * split view, and `null` clearing it there.
         */
        applyDisplaySettings(
          settings: Record<string, unknown>,
          options?: { allowSetters?: boolean },
        ): SettingsReport {
          const { height, ...rest } = settings
          const toPanel = inJunctionReadingView(self)
          if (toPanel && typeof height === 'number') {
            self.setHeight(height)
          } else if (toPanel && height === null) {
            self.setPanelHeight(undefined)
          } else {
            return superApply(settings, options)
          }
          const report = superApply(rest, options)
          return { ...report, applied: ['height', ...report.applied] }
        },
      }
    })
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
