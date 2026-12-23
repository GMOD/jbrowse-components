import {
  getPropertyMembers,
  hasParent,
  isAlive,
  types,
} from '@jbrowse/mobx-state-tree'

import {
  applyConfSettings,
  configReferenceUrl,
  getConf,
  getConfigurationSchemaMetadata,
  setConf,
} from '../../configuration/index.ts'
import {
  liftPlot as liftPlotDraft,
  plotKeysOf,
  plotOf,
  plotWrites as plotWritesOf,
  schemaPlotProblems,
} from '../../configuration/plot.ts'
import {
  getContainingTrack,
  getEnv,
  getSession,
  selectedFeatureIdFor,
  statusFraction,
  statusMessageText,
} from '../../util/index.ts'
import { DEFAULT_FEATURE_WIDGET } from '../../util/openFeatureWidget.ts'
import { ElementId } from '../../util/types/mst.ts'
import {
  displaySetterName,
  noSlotSetting,
} from '../../util/unknownSnapshotKeys.ts'

import type { AnyConfigurationModel } from '../../configuration/index.ts'
import type {
  Plot,
  PlotExample,
  PlotWriteOptions,
} from '../../configuration/plot.ts'
import type { MenuItem } from '../../ui/index.ts'
import type { FeatureWidgetTypeRef } from '../../util/openFeatureWidget.ts'
import type { RpcStatus } from '../../util/progress.ts'
import type { Feature } from '../../util/simpleFeature.ts'
import type { UnappliedSetting } from '../../util/unknownSnapshotKeys.ts'
import type { ExportReadOptions } from './saveTrackFileTypes/types.ts'
import type { Instance } from '@jbrowse/mobx-state-tree'
import type React from 'react'

// configuration is the reference every concrete display adds at instantiation
// (see DisplayModel below); the base model composes before it exists, hence
// the cast rather than a prop
function configurationOf(self: object) {
  return (self as unknown as DisplayModel).configuration
}

/**
 * #stateModel BaseDisplay
 * #category display
 * Holds a display's parent track, the adapter config read from that track, its
 * load status and error, and the component that draws it. Every display
 * composes this model.
 */
function stateModelFactory() {
  return types
    .model('BaseDisplay', {
      /**
       * #property
       */
      id: ElementId,
      /**
       * #property
       */
      type: types.string,
    })
    .volatile(() => ({
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
      error: undefined as unknown,
      statusMessage: undefined as string | undefined,
      /**
       * #volatile
       * determinate progress fraction [0,1] for the current status, or
       * undefined when the in-flight phase is indeterminate. Set alongside
       * `statusMessage` by `setStatusMessage`; a display that never shows a
       * bar simply leaves it undefined.
       */
      statusProgress: undefined as number | undefined,
    }))
    .views(self => ({
      /**
       * #getter
       */
      get parentTrack() {
        if (!hasParent(self)) {
          console.warn(
            `[BaseDisplayModel] parentTrack accessed with no parent: alive=${isAlive(self)} type=${self.type}`,
          )
        }
        return getContainingTrack(self)
      },
      /**
       * #getter
       * the session's selected feature's id, when it was selected from this
       * display's track
       */
      get selectedFeatureId() {
        return isAlive(self)
          ? selectedFeatureIdFor(
              getSession(self),
              this.parentTrack.configuration.trackId,
            )
          : undefined
      },
    }))
    .views(self => ({
      /**
       * #getter
       */
      get RenderingComponent(): React.FC<{
        model: typeof self
        onHorizontalScroll?: (distance: number) => void
        blockState?: Record<string, unknown>
      }> {
        const { pluginManager } = getEnv(self)
        return pluginManager.getDisplayType(self.type)
          .ReactComponent as React.FC<{
          model: typeof self
          onHorizontalScroll?: (distance: number) => void
          blockState?: Record<string, unknown>
        }>
      },

      /**
       * #getter
       */
      get DisplayBlurb(): React.FC<{ model: typeof self }> | null {
        return null
      },

      /**
       * #getter
       */
      get adapterConfig(): Record<string, unknown> {
        // `Record<string, unknown>` is as narrow as this can honestly get: which
        // adapter a track uses is open-ended, so the *contents* are
        // unpredictable. The *shape* is not, and that is the part worth
        // declaring. Leaving it to infer `getConf`'s `any` was the status quo and
        // it propagated: every consumer's RPC arg and adapter spec takes
        // `Record<string, unknown>`, so they accepted whatever they were handed,
        // and two displays re-declared this getter locally just to annotate it.
        //
        // Not `| undefined` — see `BaseTrackModel.adapterConfig` for the probe
        // showing the slot always materializes an object.
        //
        // This is a snapshot, so read a specific slot with an array path off the
        // live node (`getConf(track, ['adapter', 'x'])`) rather than off this —
        // `types.stripDefault` omits a slot at its default.
        return getConf(self.parentTrack, 'adapter')
      },

      /**
       * #getter
       * Returns true if the parent track is minimized. Used to skip
       * expensive operations like autoruns when track is not visible.
       */
      get isMinimized() {
        return self.parentTrack.minimized
      },

      /**
       * #getter
       * Overridable hook (default `undefined`): what the pointer is currently
       * over, for readers **outside** the display. `LinearGenomeViewContainer`
       * publishes it to `session.hovered`, the view-wide "what is the user
       * pointing at" channel a plugin can subscribe to.
       *
       * Declared here because a cross-display consumer can only read a name the
       * base declares — the same reason `FetchMixin.fetchInert` is a
       * hook rather than a getter each display invents.
       *
       * `unknown` because the payload genuinely differs — a read, a wiggle bin,
       * a SNP, a genotype cell — and `session.hovered` is typed to match ("can
       * be anything; code that wants to deal with this should examine it").
       * Narrow it in the override.
       */
      get hoveredFeature(): unknown {
        return undefined
      },

      /**
       * #getter
       * Overridable hook (default `'feature'`): the singular word for one of
       * the things this display draws, as a menu row or a chip says it —
       * "Hide this read", "Showing 3 variants".
       *
       * Declared here for the same reason as `hoveredFeature` above: it is read
       * across the display boundary, by chrome that does not know which display
       * it is drawing for (`SoloSelectionChip`, alignments' group-label
       * overlay), and a name declared only on the base is available to every
       * such consumer.
       *
       * **A control keeps the generic word; content takes this one.** "Variant
       * height" reads as a different setting from "Feature height" when it is
       * the same one, so the shared menus stay on "feature" however the display
       * answers here, and the noun varies where it names what the user is
       * looking at — "Showing 3 variants", "Hide this read". A display drawing
       * something the generic word already fits is right to leave this alone.
       *
       * Distinct from the per-hit noun a context menu takes off the clicked
       * item's own `type` ("mRNA", "gene"); that names one annotation, this
       * names what the track holds. The hit noun falls back to this.
       */
      get featureNoun(): string {
        return 'feature'
      },

      /**
       * #getter
       * The widget `openFeatureWidget` opens for one of this display's
       * features: the one the parent track's type declares (a read on an
       * AlignmentsTrack, a variant on a VariantTrack), so every display on a
       * track shares one drawer panel. The generic feature widget when the
       * track type declares none, or names one no loaded plugin registers.
       *
       * A display overrides it only when its features are a different kind
       * from its track's.
       */
      get featureWidgetType(): FeatureWidgetTypeRef {
        const { pluginManager } = getEnv(self)
        const declared = pluginManager.getTrackType(
          self.parentTrack.configuration.type,
        ).featureWidget
        return declared && pluginManager.widgetTypes.has(declared.type)
          ? declared
          : DEFAULT_FEATURE_WIDGET
      },
    }))
    .views(self => ({
      /**
       * #method
       * props passed to the renderer's React "Rendering" component.
       * these are client-side only and never sent to the worker.
       * includes displayModel and callbacks
       */
      renderingProps() {
        return {
          displayModel: self,
        }
      },

      /**
       * #method
       */
      trackMenuItems(): MenuItem[] {
        return []
      },

      /**
       * #method
       * The features this display draws the fetched ones as, before any filter,
       * which `exportedFeatures` keeps some of: by default the fetched ones.
       */
      exportCandidates(features: Feature[]): Feature[] {
        return features
      },

      /**
       * #method
       * Of the features "Save track data" fetched, the ones this display
       * draws: by default all of them. A display with a filter overrides it,
       * so the file holds what the track shows.
       */
      exportedFeatures(
        features: Feature[],
        _reads?: ExportReadOptions,
      ): Feature[] | Promise<Feature[]> {
        return features
      },

      /**
       * #method
       * The problems in a config that cannot be drawn as written: by default
       * the schema's rules over its color objects and value axes, the ones
       * `jbrowse validate` runs. A display with additional rules overrides it.
       * `plotProblems` asks it of a draft and `notices` of the live config,
       * so Edit plot and the corner never disagree.
       */
      configProblemsOf(conf: AnyConfigurationModel): string[] {
        return schemaPlotProblems(conf)
      },

      /**
       * #getter
       * Notices from the loaded data beside the config, such as a field no
       * fetched feature has. Empty unless a display overrides it.
       */
      get liveNotices(): string[] {
        return []
      },
    }))
    .actions(self => ({
      /**
       * #action
       */
      setStatusMessage(status?: RpcStatus) {
        // derive the indeterminate label and the determinate fraction from the
        // one status transport; displays with no bar just ignore statusProgress
        self.statusMessage = statusMessageText(status)
        self.statusProgress = statusFraction(status)
      },
      /**
       * #action
       */
      setError(error?: unknown) {
        self.error = error
      },
      /**
       * #action
       * Overridable hook (default no-op): drop whatever `hoveredFeature`
       * reports. The writing twin of that getter, and what
       * `installClearHoverOnViewportChange` calls.
       *
       * A display that stores its hover owes an override; one that derives it
       * from the live pointer (Hi-C, LD) owes nothing, and the default
       * costs it nothing. Declared here so the clear can be installed for every
       * display rather than remembered per display — forgetting it is the
       * failure DISPLAY_PIPELINE.md's stored-hover section is about.
       */
      clearHoveredFeature() {},

      /**
       * #action
       * base display reload does nothing, see specialized displays for details
       */
      reload() {},

      /**
       * #action
       * Apply a set of display settings to the live display, and report which
       * were applied. Each key runs through the display config schema's
       * `preProcessSnapshot` (shorthand expansions and legacy-key migrations,
       * as `showTrackGeneric` applies to a session spec's inline track keys),
       * then writes the matching config slot. A key naming a channel (`facet`,
       * `color`, `rows`, any object declaring `writes: 'whole'`) replaces the
       * whole object, its shorthand lifted by that schema, and `null` clears
       * it; any other object, `encoding` among them, names members inside it and
       * leaves the rest. Keys that are not slots
       * come back in `unapplied` as `{ key, reason }`, so a caller can tell a
       * misspelling from a key that has an action instead of a slot, or that
       * is a property of the display with no action (`display-prop`).
       *
       * `allowSetters` also routes a non-slot key to a single-argument action
       * named `set<Key>`. It is off by default because session specs, share
       * links and embeds pass untyped JSON here, and a default fallback would
       * let them call internal setters (`setError`, `setScrollTop`, ...) and
       * call multi-argument setters with one argument. A caller that wants a
       * specific action can call it directly.
       *
       * A key whose write threw is reported in `failed`. Only `failed` means
       * the caller passed a bad value. `unapplied` needs the caller's own
       * context to read: `showTrackGeneric` spreads the same settings into the
       * display's snapshot, so a `display-prop` key has already landed by
       * the time it reports here, while the restyle path spreads
       * nothing and every entry there did nothing.
       *
       * An unknown key is reported, not thrown: the unapplied keys agent evals
       * met were settings living elsewhere, which an `owners` pointer fixes
       * and a throw does not.
       *
       * A per-key error does not abort the remaining keys. A caller
       * mid-`showTrack` has already pushed the track, and one rejected value
       * should not leave it half-configured.
       */
      applyDisplaySettings(
        settings: Record<string, unknown>,
        options?: { allowSetters?: boolean },
      ) {
        const configuration = configurationOf(self)
        const { applied, undeclared, failed } = applyConfSettings(
          configuration,
          settings,
        )
        const unapplied: UnappliedSetting[] = []
        for (const [key, value] of Object.entries(undeclared)) {
          if (!key || key === 'type') {
            unapplied.push({ key, reason: key ? 'display-type' : 'no-slot' })
            continue
          }
          const setter = (self as unknown as Record<string, unknown>)[
            displaySetterName(key)
          ]
          if (typeof setter !== 'function') {
            unapplied.push(
              Object.hasOwn(getPropertyMembers(self).properties, key)
                ? { key, reason: 'display-prop' }
                : noSlotSetting(
                    getConfigurationSchemaMetadata(configuration),
                    key,
                  ),
            )
          } else if (!options?.allowSetters) {
            unapplied.push({ key, reason: 'setter-only' })
          } else {
            try {
              ;(setter as (value: unknown) => void)(value)
              applied.push(`${key} (via setter)`)
            } catch (e) {
              failed.push({ key, error: `${e}` })
            }
          }
        }
        return { applied, unapplied, failed }
      },
    }))
    .views(self => ({
      /**
       * #getter
       * The grammar settings this display's config declares with `plot`
       * (`plotKeysOf`): what "Edit plot..." edits. Empty on a display with
       * none, which then offers no editor.
       */
      get plotKeys(): string[] {
        return plotKeysOf(configurationOf(self))
      },
      /**
       * #getter
       * Those settings as declared, defaults left off and a shorthand written
       * as a config file writes it. An agent edits a `structuredClone` of it,
       * checks it with `plotProblems` and hands it to `applyPlot`.
       */
      get plot(): Plot {
        return plotOf(configurationOf(self))
      },
      /**
       * #getter
       * `configProblemsOf` the live config.
       */
      get configNotices(): string[] {
        return self.configProblemsOf(configurationOf(self))
      },
    }))
    .views(self => ({
      /**
       * #getter
       * Every line the display has to say about what it cannot draw as
       * written, as an agent's settle report reads them: `configNotices`,
       * then `liveNotices`.
       */
      get notices(): string[] {
        return [...self.configNotices, ...self.liveNotices]
      },
    }))
    .views(self => ({
      /**
       * #getter
       * The lines the display chrome's corner chip lists: `notices`, less any
       * a display shows in a separate chip.
       */
      get cornerNotices(): string[] {
        return self.notices
      },
      /**
       * #getter
       * The worked examples this display type declares, which "Edit plot..."
       * offers as buttons.
       */
      get plotExamples(): readonly PlotExample[] {
        const { pluginManager } = getEnv(self)
        return pluginManager.getDisplayType(self.type).plotExamples
      },
      /**
       * #getter
       * This display type's page in the config reference, which lists every
       * setting it takes.
       */
      get configDocsUrl(): string {
        return configReferenceUrl(configurationOf(self))
      },
      /**
       * #method
       * A draft as the config would hold it, merged over `plot`, throwing what
       * a config file would be refused for. It leaves the display unchanged.
       */
      liftPlot(draft: Plot, options?: PlotWriteOptions): AnyConfigurationModel {
        return liftPlotDraft(configurationOf(self), draft, options)
      },
      /**
       * #method
       * What a draft would report once applied, throwing a refusal as
       * `liftPlot` does: `configProblemsOf` the lifted draft. The draft still
       * applies, and draws what it can.
       */
      plotProblems(draft: Plot, options?: PlotWriteOptions): string[] {
        return self.configProblemsOf(
          liftPlotDraft(configurationOf(self), draft, options),
        )
      },
      /**
       * #method
       * What applying a draft would write, by setting: the lifted value where
       * it differs from `plot`, `null` where it resets one. Throws a refusal.
       */
      plotWrites(
        draft: Plot,
        options?: PlotWriteOptions,
      ): Record<string, unknown> {
        return plotWritesOf(configurationOf(self), draft, options)
      },
    }))
    .actions(self => ({
      /**
       * #action
       * Write a draft over `plot` as a settings bag writes: a setting left out
       * stays, `null` resets one, a channel (`writes: 'whole'`, such as
       * `color`) is replaced whole, a keyed object such as `facet` keeps the
       * members keyed to its field (`sort`, `hidden`) only while that field
       * stays, any other object takes the members the draft names, and a list
       * such as `filter` is replaced whole, so a draft lists every entry it
       * keeps and `[]` clears it. Under `whole` the draft
       * is the plot entire, as the "Edit plot..." text is: a setting it leaves
       * out resets. A draft the schema
       * refuses, or naming a setting outside the plot, throws before anything
       * is written.
       */
      applyPlot(draft: Plot, options?: PlotWriteOptions) {
        const configuration = configurationOf(self)
        for (const [key, value] of Object.entries(
          self.plotWrites(draft, options),
        )) {
          setConf(configuration, key, value)
        }
      },
    }))
}

export const BaseDisplay = stateModelFactory()
export type BaseDisplayStateModel = typeof BaseDisplay
export type BaseDisplayModel = Instance<BaseDisplayStateModel>

/**
 * The shape every display instance held in a track's `displays` array
 * satisfies: the composed `BaseDisplay` state model (RenderingComponent,
 * DisplayBlurb, trackMenuItems, ...) plus the `configuration`
 * reference every display gains at instantiation. This is the concrete
 * element type behind `BaseTrackModel.displays`, which the runtime plugin
 * union erases to `any`.
 */
export interface DisplayModel extends BaseDisplayModel {
  configuration: AnyConfigurationModel & { displayId: string }
}
