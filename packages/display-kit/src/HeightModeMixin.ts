import { getConf, setConf } from '@jbrowse/core/configuration'
import { types } from '@jbrowse/mobx-state-tree'

import TrackHeightMixin from './TrackHeightMixin.tsx'
import { containingHost } from './foundationView.ts'

import type { HeightMode } from './heightMode.ts'
import type { HeightModeConfigModel } from './heightModeConfigSchemaFields.ts'

/**
 * The whole of what `HeightModeMixin` needs a composing display to be. The
 * `configuration` names this mixin's own field table rather than
 * `AnyConfigurationModel` so the four slot names below are checked.
 */
export type HeightModeHost = { configuration: HeightModeConfigModel }

// The mixin's own `self` is the empty model it declares, so it can't see the
// props the concrete display supplies; every display composing this is a
// BaseDisplay, so they are really there.
const confNode = (self: object) => self as HeightModeHost

/**
 * The track-height strategy off the `heightMode` slot, which `HeightModeMixin`
 * installs and a static host composes beside its config node.
 */
export function heightModeViews(self: HeightModeHost) {
  return {
    /**
     * #getter
     * The track-height strategy (`fixed`/`grow`/`fit`).
     */
    get heightMode(): HeightMode {
      return getConf(self, 'heightMode')
    },
    /**
     * #getter
     * `grow` mode as a boolean, derived from the unified `heightMode` slot.
     */
    get autoHeight(): boolean {
      return this.heightMode === 'grow'
    },
    /**
     * #getter
     * `fit` mode as a boolean, derived from the unified `heightMode` slot.
     */
    get fitHeightToDisplay(): boolean {
      return this.heightMode === 'fit'
    },
    /**
     * #getter
     * Ceiling `grow` mode sizes the track to, in px (content past it scrolls).
     * Lives here rather than as a constant so a track whose whole point is a
     * deep pileup can raise it; both displays that own a `grownHeight` read
     * this, so the two can't diverge.
     */
    get growMaxHeight(): number {
      return getConf(self, 'growMaxHeight')
    },
  }
}

/**
 * The height the fit and grow layouts pack into, off `TrackHeightMixin`'s
 * `allottedHeight`, which `HeightModeMixin` installs and a static host
 * composing `TrackHeightMixin` installs too.
 */
export function fitTargetHeightViews(self: { allottedHeight: number }) {
  return {
    /**
     * #getter
     * The height the track is allotted (`TrackHeightMixin.allottedHeight`:
     * the slot's, or a ring's band) — the fit target the fit/grow layout
     * scales or packs content into. Read there instead of the reactive
     * `height` getter to break the grow-mode cycle
     * (`height`->grownHeight->layout->height). Equals `height` in fixed/fit.
     */
    get fitTargetHeight(): number {
      return self.allottedHeight
    },
  }
}

/**
 * The track height under the `heightMode` strategy, past the display's
 * `growTargetHeight` hook, which `HeightModeMixin` installs.
 */
export function grownHeightViews(self: {
  autoHeight: boolean
  fitTargetHeight: number
  growMaxHeight: number
  growTargetHeight: number
  hostInitialized: boolean
}) {
  return {
    /**
     * #getter
     * Target track height for `grow`: what the content wants, capped so a
     * deep stack doesn't grow the track to thousands of px (the remainder
     * scrolls). What `setHeightMode` writes into the slot on leaving grow.
     */
    get grownHeight(): number {
      return Math.min(self.growTargetHeight, self.growMaxHeight)
    },
    /**
     * #getter
     * In grow mode the track height follows the laid-out content reactively —
     * no autorun writes the height config slot, so a settled relayout never
     * churns the persisted session nor bakes a momentary height. Fixed/fit
     * read the slot (fit shrinks content to fill it).
     *
     * Guarded on `hostInitialized`: `growTargetHeight` transitively reads
     * view-geometry getters that throw before the view is measured, and unlike
     * an autorun (whose MobX error boundary would swallow the pre-init throw)
     * a getter propagates it into render/hydration. Overrides
     * `TrackHeightMixin.height`.
     */
    get height(): number {
      return self.autoHeight && self.hostInitialized
        ? this.grownHeight
        : self.fitTargetHeight
    },
  }
}

/**
 * #stateModel HeightModeMixin
 * #category display
 * #crossCuttingMixin Track-height strategy over `TrackHeightMixin()`, which it composes and whose `height` and `resizeHeight` it overrides. `growTargetHeight` (default = the allotted height). Brings `heightMode`/`autoHeight`/`fitHeightToDisplay`, `grownHeight`, the reactive `height` override, `setHeightMode`, which writes the grown height into the slot on leaving grow, and the grow-aware `resizeHeight`
 *
 * The whole track-height strategy every display with a `heightMode` config slot
 * shares (the feature display, the alignments display), so the
 * fixed/grow/fit vocabulary is identical by construction rather than by two call
 * sites that happen to agree. What differs between the two — canvas fits a
 * feature stack, alignments a grouped pileup — is exactly one getter,
 * `growTargetHeight`.
 *
 * `heightMode` is the single source of truth; `autoHeight`/`fitHeightToDisplay`
 * are plain-flag conveniences derived from it. `fitTargetHeight` is the raw drag-resizable
 * `height` slot, read by the fit/grow layout machinery INSTEAD of the reactive
 * `height` getter: in grow mode `height` returns the content-derived grown height,
 * so routing the layout through it would make that height depend on itself (a MobX
 * computed cycle). In fixed/fit mode `fitTargetHeight` equals `height`.
 *
 * **Grow mode lives here in full.** A display supplies one getter —
 * `growTargetHeight`, the height its laid-out content wants — and gets
 * `grownHeight` (that, capped at `growMaxHeight`), the reactive `height`
 * override, the drag-resize that leaves grow first, and the `setHeightMode`
 * base.
 *
 * Must be composed **after** `TrackHeightMixin`: it overrides that mixin's
 * `height` getter and `resizeHeight` action, and `types.compose` resolves a
 * collision to the later argument. The `no-restricted-syntax` lint rule rejects the wrong order
 * written in one `types.compose` and reports what it costs.
 */
export default function HeightModeMixin() {
  return types
    .compose('HeightModeMixin', TrackHeightMixin(), types.model({}))
    .views(self => heightModeViews(confNode(self)))
    .views(self => fitTargetHeightViews(self))
    .views(self => ({
      /**
       * #getter
       * Overridable hook: the height this display's laid-out content wants, in
       * px, before the `growMaxHeight` cap. Canvas answers with its settled
       * feature stack, alignments with its stacked-sections height. The default
       * is the raw slot, so a display that composes this without answering just
       * behaves as if it were fixed.
       *
       * **It must not read the reactive `height` getter**, directly or through a
       * layout that does — in grow mode `height` returns `grownHeight`, so that
       * is a MobX computed cycle. Read `fitTargetHeight`/`growMaxHeight`
       * instead; both users do, and say so.
       */
      get growTargetHeight(): number {
        return self.fitTargetHeight
      },
      /**
       * #getter
       * Whether the containing view is measured, which a grown `height`
       * waits on.
       */
      get hostInitialized(): boolean {
        return containingHost(self).initialized
      },
    }))
    .views(self => grownHeightViews(self))
    .actions(self => ({
      /**
       * #action
       * Set the track-height strategy by writing the unified `heightMode` slot;
       * the modes are mutually exclusive by construction. Leaving grow writes the
       * grown height into the `height` slot in the same action, so the track
       * keeps the height on screen. An undo, a reset or a settings write leaves
       * grow without this action and takes the height the slot states.
       * Entering a non-`fixed` mode drops a leftover scroll offset that the
       * reconfigured height contradicts — neither fit nor grow generally
       * scrolls, and a sticky canvas left at an out-of-range offset paints
       * clipped or blank with no DOM scroll event to resync it. Displays with
       * more transient state to reset super-capture this.
       */
      setHeightMode(mode: HeightMode) {
        // `grownHeight` read bare, exactly as `resizeHeight` below reads it: a
        // mode switch is a user gesture, so the view is measured by the time it
        // can fire (the reaction's exits are the ones that need the init guard).
        if (self.autoHeight && mode !== 'grow') {
          self.setHeight(self.grownHeight)
        }
        setConf(confNode(self), 'heightMode', mode)
        if (mode !== 'fixed') {
          self.setScrollTop(0)
        }
      },
    }))
    .actions(self => ({
      /**
       * #action
       * Drag-resize. A manual drag means the user wants a fixed height, so leave
       * grow first — otherwise the reactive `height` getter re-derives
       * `grownHeight` on the next relayout and the drag appears to do nothing.
       * The displayed (grown) height is read *before* the flip and written as
       * `displayed + distance`.
       * Overrides `TrackHeightMixin.resizeHeight`.
       */
      resizeHeight(distance: number) {
        const displayed = self.autoHeight
          ? self.grownHeight
          : self.fitTargetHeight
        if (self.autoHeight) {
          self.setHeightMode('fixed')
        }
        return self.setHeight(displayed + distance) - displayed
      },
    }))
}
