---
title: MST patterns
description: Common MobX-State-Tree patterns used across JBrowse plugins
guide_category: Core concepts
---

For a plugin author writing a state model. JBrowse uses
`@jbrowse/mobx-state-tree`, a fork of
[MobX-State-Tree](https://mobx-state-tree.js.org/) with the same public API, so
the upstream documentation applies. These are the idioms JBrowse relies on.

## autorun inside useEffect

To run a side-effect from model state in a React component, start an `autorun`
in a `useEffect` and return its disposer. It re-runs for every observable it
reads, and those need no entry in the dependency array:

<!-- include: plugins/variants/src/LDDisplay/components/LDDisplayComponent.tsx#autorunInEffect -->

```tsx
useEffect(() => {
  const dispose = autorun(() => {
    const xJ = snp2 && model.locusViewportX(snp2.refName, snp2.start)
    const xI = snp1 && model.locusViewportX(snp1.refName, snp1.start)
    view.setVolatileGuides(
      xJ !== undefined && xI !== undefined ? [{ xPos: xJ }, { xPos: xI }] : [],
    )
  })
  return () => {
    dispose()
    view.setVolatileGuides([])
  }
}, [snp1, snp2, model, view])
```

Prefer `autorun` over `reaction`, which is for an effect that should follow only
one expression.

To read an observable **without** re-running on it, wrap the read in
`untracked()`. The dotplot rebuilds its geometry on zoom but not on pan, so it
reads the pan offset untracked:

<!-- include: plugins/dotplot-view/src/DotplotDisplay/afterAttach.ts#untracked -->

```ts
// GPU precision anchor: the viewport-start cumBp per axis at build time.
// Read offsetPx untracked so panning alone doesn't rebuild geometry
// (pan is a uniform-only update on the GPU); a zoom changes bpPerPx,
// which IS tracked, so the base is recaptured near the view on zoom.
// Whole bp, so an integer coordinate minus it stays exact in Float32
// out to 2^24 bp.
// eslint-disable-next-line no-restricted-syntax -- effect input: the geometry build consumes the pan offset, zoom is the decision
const { baseH, baseV } = untracked(() => ({
  baseH: Math.round(hview.offsetPx * hview.bpPerPx),
  baseV: Math.round(vview.offsetPx * vview.bpPerPx),
}))
```

For an expensive effect, put everything that should trigger it in one computed,
track only that, and read the raw values inside `untracked`.

:::warning An autorun must do its own reads

**MST actions run untracked.** Move an autorun's body into an action and the
autorun depends on nothing: it runs once and never again, with no error. Keep
the reads in the autorun, even if an action repeats them.

`self.someAction(getSnapshot(self))` does track, because the snapshot is taken
before the action starts.

:::

## Model composition

`types.compose(name, ...types)` layers mixins onto a base model. All parts go in
one call, since a model type has no `.compose()` method. A mixin is a function
returning a model type:

<!-- include: plugins/maf/src/LinearMafDisplay/stateModel.ts#compose -->

```ts
.compose(
  'LinearMafDisplay',
  types.compose(
    BaseDisplay,
    TrackHeightMixin(),
    MultiRegionDisplayMixin(),
  ),
  StoredHoverMixin<MafRowHover>((a, b) => a.name === b.name),
  CoarseTierMixin<MafRegionPayload<MafSummaryRecord[]>>(),
  LegendMixin(),
  ColorWritesMixin(),
  TreeSidebarMixin<MafRow>(),
  ContextMenuMixin<MafContextMenuInfo>(),
  ScoreScaleMixin(COVERAGE_Y_PATHS),
  types.model({
    /**
     * #property
     */
    type: types.literal('LinearMafDisplay'),
    /**
     * #property
     */
    configuration: ConfigurationReference(configSchema),
  }),
)
```

A compose of more than eleven parts loses the type of every property with no
error, so nest some in an inner `types.compose`, as here.

`.views()`, `.actions()` and `.volatile()` chain onto the result. Keep a model's
chain in one file, so the order is readable.

## Chaining multiple .views() blocks

`self` inside a `.views()` block has everything the model had **before** that
block. When one getter needs another, put the first in an earlier block. Every
getter after this one can read `self.conf`:

<!-- include: plugins/marks/src/LinearMarkDisplay/model.ts#chainedViews -->

```ts
.views(self => ({
  /**
   * #getter
   * the config typed off the concrete schema
   */
  get conf(): LinearMarkDisplayConfig {
    return self.configuration
  },
}))
```

## types.frozen

Use `types.frozen()` for plain JSON that is large, or that you never edit field
by field. Give it the type as a parameter:

<!-- include: packages/tree-sidebar/src/TreeSidebarMixin.ts#frozenProp -->

```ts
sortRowsBy: types.maybe(types.frozen<RowSortSpec>()),
```

- MST compares a frozen value by reference and does not track fields inside it.
  To change it, replace the whole value.
- To react to one field, copy it into a property or a `.volatile()` field.

To make an autorun depend on a value it does not use, `void` it. A retry button
works this way, by increasing a counter that the fetch reads:

```ts
addDisposer(
  self,
  autorun(
    () => {
      void self.reloadCounter
      self.fetchHeader(self.adapterConfig)
    },
    { name: 'FetchHeader' },
  ),
)
```

Give every autorun a `name`, which MobX shows when you debug what re-ran.

## self over this in .views()

`self` and `this` are the same object when the code runs. They differ in what
TypeScript knows:

- `self` has everything from **earlier** blocks, and not the getters beside this
  one.
- `this` has only the getters in the **same** block.

Prefer `self`, and use `this` for a getter in the same block. This block uses
both:

<!-- include: plugins/variants/src/LinearVariantDisplay/variantRowViews.ts#sameBlockThis -->

```ts
/**
 * #getter
 * Whether a circular view's ring hosts the display (`hostHeight`).
 * The ring samples one canvas of its strip, the records band's.
 */
get inRing(): boolean {
  return self.hostHeight !== undefined
},
/**
 * #getter
 * Whether the VCF has genotype rows to draw or hide, whatever hosts the
 * display: it lists samples, more than one or one whose row somebody
 * asked for. While the listing is reread, the samples it last held
 * answer. Until the first lands, true, but in a view the display opens
 * compact in only if somebody asked for the rows.
 */
get hasSampleRows(): boolean {
  const sampleCount =
    self.adapterSamples?.length ??
    self.sampleListing?.value.length ??
    (self.opensCompact ? 1 : undefined)
  return !(
    sampleCount === 0 ||
    (sampleCount === 1 && !self.genotypesShowWritten)
  )
},
/**
 * #getter
 * Whether the records band is the display, every record the filter
 * admits, sized by `heightMode` and lettered as a feature track: a VCF
 * with no samples, a one-sample call set whose row nobody asked for,
 * or a ring, which draws one canvas and so the records alone.
 */
get recordsOnly(): boolean {
  return !this.hasSampleRows || this.inRing
},
/**
 * #getter
 * Whether genotype rows draw: `genotypes.show`, on a VCF with samples.
 * Hidden, the rows take no height and the records band is the track.
 */
get drawsGenotypeRows(): boolean {
  return self.showGenotypes && !this.recordsOnly
},
```

A getter read through `this` needs an explicit return type, as `recordsOnly`
has. Without it TypeScript reports a circular reference.

To extend a method you inherited, take the original off `self` **outside** the
returned object. Read inside, it would be your own override, calling itself:

<!-- include: plugins/maf/src/LinearMafDisplay/stateModel.ts#superMethod -->

```ts
.views(self => {
  const { trackMenuItems: superTrackMenuItems } = self
  return {
    /**
     * #method
     */
    trackMenuItems() {
      return [
        ...superTrackMenuItems(),
        ...buildMafTrackMenuItems(self),
        ...editPlotMenuItems(self, getCoverageMenuItems(self)),
        ...mafLaunchMenuItems({
          session: getSession(self),
          model: self,
          view: self.view,
          pluginManager: getEnv(self).pluginManager,
        }),
      ]
    },
  }
})
```

## Volatile state

Use `.volatile(() => ({ … }))` for state a reload should reset, such as what the
pointer is over. It is left out of snapshots. Fetched data does not go here: a
display's foundation stores it, and the display
[reads it back](/docs/developer_guides/plotting_features#step-3-the-config-schema-and-the-mst-model).

<!-- include: plugins/features/src/LinearBasicDisplay/baseModel.ts#volatile -->

```ts
/**
 * #volatile
 */
featureIdUnderMouse: undefined as string | undefined,
/**
 * #volatile
 */
subfeatureIdUnderMouse: undefined as string | undefined,
/**
 * #volatile
 * the hover tooltip's rows, each rendered as a separate element — see
 * hoverTooltipRows for why this is a list and not one HTML string
 */
mouseoverExtraInformation: undefined as string[] | undefined,
/**
 * #volatile
 * genomic base currently hovered in a feature sequence dialog opened
 * from this display, read by the LGV crosshair overlay
 */
sequenceHoverPosition: undefined as SequenceHoverPosition | undefined,
/**
 * #volatile
 */
onScreenIdsMemo: createMembershipMemo(),
```

- Write `undefined as T | undefined` where the initial value does not give the
  type.
- An observable map tracks each key separately, so an autorun reading
  `map.get(key)` re-runs only when that key changes.

## See also

- [](/docs/developer_guides/data_fetching)
- [](/docs/developer_guides/configuration_schema)
- [](/docs/developer_guides/creating_view)
