---
title: Custom view types
description: Add entirely new view panels such as DotplotView or CircularView
guide_category: Plugins
---

For a plugin author who needs a panel of their own beside `LinearGenomeView`,
`DotplotView` and `CircularView`. A view is a state model and a React component,
and does not have to show tracks.

## When to add a custom view type

Add a view type when you need a panel whose layout, state and toolbar do not fit
inside an existing view. Examples:

- `jbrowse-plugin-msaview` adds a multiple sequence alignment view that has no
  underlying tracks at all
- `DotplotView` and `LinearSyntenyView` host synteny tracks but with a separate
  axis and layout logic

To render features differently inside the linear genome view, use
[a custom display type](/docs/developer_guides/creating_display).

## Minimal walkthrough

The [plugin templates](/docs/developer_guides/simple_plugin) come with a small
working view in `src/HelloView`. Built-in views register the same way. The
dotplot's:

<!-- include: plugins/dotplot-view/src/DotplotView/index.ts -->

```ts
import ViewType from '@jbrowse/core/pluggableElementTypes/ViewType'
import { lazyWithPreload } from '@jbrowse/core/util/lazyWithPreload'

import { dotplotLaunchKeys } from './launchKeys.ts'

import type PluginManager from '@jbrowse/core/PluginManager'
import type { ViewTypeRegistry } from '@jbrowse/core/PluginManager'

export default function DotplotViewF(pluginManager: PluginManager) {
  pluginManager.addViewType(() => {
    // annotated against the registry rather than inferred, which is what
    // makes a hand-written augmentation earn what `getViewType` promises
    // its callers — see `ViewTypeRegistry`
    const stateModel = (): Promise<ViewTypeRegistry['DotplotView']> =>
      import('./model.ts').then(f => f.default(pluginManager))
    return new ViewType({
      name: 'DotplotView',
      displayName: 'Dotplot view',
      stateModel,
      launchKeys: dotplotLaunchKeys,
      ReactComponent: lazyWithPreload(
        () => import('./components/DotplotView.tsx'),
      ),
    })
  })
}
```

`ViewType` takes four core options:

- **`name`** — what a session snapshot and a URL spec store.
- **`displayName`** — what the view launcher's dropdown shows.
- **`stateModel`** — a [mobx-state-tree](/docs/developer_guides/mst_patterns)
  model, or a function returning a promise for one, as here. With a function the
  model loads when a session first opens the view.
- **`ReactComponent`** — receives `{ model }` as a prop. Wrap it in
  `React.lazy`, so it too loads when a session opens the view.

The rest are optional:

- **`launchKeys`** lists the settings a launch accepts that are not properties
  of the model, such as the dotplot's `tracks`. Without it, JBrowse cannot warn
  about a misspelled one.

- **`extendedName`** names another view type whose displays yours should also
  accept. A view extending `LinearGenomeView` needs it, since each display
  registers for one view type.
- **`viewMetadata: { hiddenFromGUI: true }`** keeps the type out of the view
  launcher's dropdown, for a view opened only by another view or a link.
- **`keyboardShortcuts`** — `{ keys, description }` rows the Help widget lists
  under the view's `displayName`. Have your key handler read the same array, as
  `LinearGenomeView`'s `lgvKeyboardShortcuts` does, so the list matches what the
  keys do.

## Opening the view

Call `await session.launchView('DotplotView', { ... })`. `addView` is
synchronous, and throws for a view whose `stateModel` is a function that has not
loaded yet.

To have TypeScript check the settings you pass, add your view to
[`ViewTypeRegistry`](/docs/developer_guides/extension_points#typescript-types-for-extension-points).
Without that it accepts any key, and a misspelled one is dropped with no error.

## Making the view launchable from a session spec

A saved session can restore your view as soon as it is registered. To open one
from a [session spec](/docs/urlparams) in a URL, also register a
`LaunchView-<name>` extension point. Without it, the spec fails with an error
naming the view type.

- [The LaunchView points](/docs/developer_guides/extension_points#launchview-points)
  says what your launcher receives.
- [The spreadsheet view's launcher](/docs/developer_guides/extension_points#typescript-types-for-extension-points)
  is an example to copy, with its types.

## Telling the app when the view is ready

Screenshots, the capture tools and an agent's `jb.waitReady` wait until every
open view is ready. If your view loads its content after opening, such as a
structure viewer, add a `showLoading` getter that is true until the content has
drawn. Otherwise the app reports ready while the view is blank.

A view with `initialized === false` also counts as still loading.

## Reference implementations in this repo

- `plugins/linear-genome-view/src/LinearGenomeView` - the canonical genomic
  view, with displayed regions, blocks, and a track container
- `plugins/dotplot-view/src/DotplotView` - independent X/Y axes hosting synteny
  tracks
- `plugins/spreadsheet-view/src/SpreadsheetView` - non-genomic tabular view
- `plugins/circular-view/src/CircularView` - radial layout with chord tracks

## See also

- [](/docs/developer_guides/creating_display)
- [](/docs/developer_guides/extension_points)
- [](/docs/developer_guides/mst_patterns)
- [](/docs/developer_guides/pluggable_elements)
- [VIEW_INIT.md](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/reference/VIEW_INIT.md)
  — the launch state machine under the session spec above, where `afterAttach`
  sits in it, and the convention for opening another view type on a locus
