---
title: Embedded components
description:
  Which React component to use to put a JBrowse view in your own app, and where
  to find working examples and demos for each
search_tags: react component npm
---

The embedded components are **React components** on npm: one JSX element puts a
genome browser in your page. They are the same views the full app is built from,
so a track config that works there works here.

React 19 or newer is the only peer dependency. For a page that isn't a React
app, a `<script>` bundle includes its own React; see
[non-React hosts](#non-react-hosts).

## Choosing a package

| Goal                                              | Package                                                                                                                                                      | Component              |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------- |
| One linear genome view                            | [`@jbrowse/react-linear-genome-view2`](https://www.npmjs.com/package/@jbrowse/react-linear-genome-view2), [examples](https://jbrowse.org/storybook/lgv/)     | `<LinearGenomeView>`   |
| One circular genome view (e.g. SV chord diagrams) | [`@jbrowse/react-circular-genome-view2`](https://www.npmjs.com/package/@jbrowse/react-circular-genome-view2), [examples](https://jbrowse.org/storybook/cgv/) | `<CircularGenomeView>` |
| Complete app (multiple view types, synteny, etc)  | [`@jbrowse/react-app2`](https://www.npmjs.com/package/@jbrowse/react-app2), [examples](https://jbrowse.org/storybook/app/)                                   | `<JBrowse>`            |
| Make your own custom UI around the engine         | `createViewState` + [`@jbrowse/display-ui`](https://www.npmjs.com/package/@jbrowse/display-ui), [examples](https://jbrowse.org/storybook/byo/)               | —                      |

The examples hold copy-pasteable React code, one page per task: navigating from
your own code, running a worker, theming, plugins.

## A first view

```bash
npm install @jbrowse/react-linear-genome-view2@next
```

```tsx
import { LinearGenomeView } from '@jbrowse/react-linear-genome-view2'

export default function View() {
  return (
    <LinearGenomeView
      assembly={{
        name: 'volvox',
        uri: 'https://jbrowse.org/genomes/volvox/volvox.2bit',
      }}
      tracks={[
        {
          trackId: 'genes',
          uri: 'https://jbrowse.org/code/jb2/main/test_data/volvox_quickstart/genes.sorted.gff3.gz',
        },
      ]}
      view={{ loc: 'ctgA:1-20,000', tracks: ['genes'] }}
    />
  )
}
```

- **A `tracks` entry is a track config.** With only `{ trackId, uri }`, the type
  and adapter come from the file's extension and `assemblyNames` from the
  component's `assembly`
  ([the shortest track](/docs/config_guides/tracks#the-shortest-track)).
- **The props are initial values, like an input's `defaultValue`.** Later
  changes are ignored. To switch `assembly` or plugins, change the component's
  React `key` with them, so React remounts it.
- **`@jbrowse/react-app2` has a stylesheet to import**:
  `import '@jbrowse/react-app2/styles.css'`. It holds no rules today, and any
  future CSS goes in it.

### Several views, or a synteny view

`<JBrowse>` takes `assemblies` and a list of `views`, each with its `type`. This
one opens a synteny view above a dotplot
([live](https://jbrowse.org/storybook/app/linear-synteny/)):

<!-- include: products/jbrowse-react-app/examples-site/src/examples/LinearSynteny.tsx -->

```tsx
import { JBrowse } from '@jbrowse/react-app2'

const base = 'https://jbrowse.org/code/jb2/main/test_data/volvox'

const assemblies = [
  { name: 'volvox', uri: 'https://jbrowse.org/genomes/volvox/volvox.2bit' },
  { name: 'volvox_del', uri: `${base}/volvox_del.fa` },
]

const tracks = [
  {
    type: 'SyntenyTrack',
    trackId: 'volvox_del.paf',
    assemblyNames: ['volvox', 'volvox_del'],
    adapter: {
      type: 'PAFAdapter',
      uri: `${base}/volvox_del.paf`,
      targetAssembly: 'volvox',
      queryAssembly: 'volvox_del',
    },
  },
]

export default function LinearSynteny() {
  return (
    <JBrowse
      assemblies={assemblies}
      tracks={tracks}
      views={[
        {
          type: 'LinearSyntenyView',
          views: [{ assembly: 'volvox' }, { assembly: 'volvox_del' }],
          tracks: ['volvox_del.paf'],
        },
        {
          type: 'DotplotView',
          views: [{ assembly: 'volvox' }, { assembly: 'volvox_del' }],
          tracks: ['volvox_del.paf'],
        },
      ]}
    />
  )
}
```

- **`--jbrowse-app-height`**, a CSS variable on an element around the app, is
  the app's height. Without it the app is as tall as the window
  ([example](https://jbrowse.org/storybook/app/fit-to-container/)).
- **`menuBar={{ show: false }}`** leaves out the bar across the top: the menus,
  the session name and your `headerButtons`. Each view keeps its own menu.
- For one linear or circular view, use that package, which has no such bar.

### Loading and errors

Each component shows a loading label while it builds. A build that fails, such
as a genome that does not exist, throws from render, and without an error
boundary React removes your whole page. `EngineBoundary` from
`@jbrowse/display-ui/embed` is one, with a retry button.

[](/docs/tutorials/embed_linear_genome_view) builds a page from one script tag,
then puts the same view in a React app.

## Embedded views versus the full app

Embedded views are for genome browsing inside an existing page. For a standalone
browser, run [JBrowse Web](/docs/quickstart_web). `@jbrowse/react-app2` sits
between: the whole app as a React component.

|                | Single-view components (LGV, CGV) | `@jbrowse/react-app2`           | JBrowse Web                                                      |
| -------------- | --------------------------------- | ------------------------------- | ---------------------------------------------------------------- |
| View types     | One only                          | All of them, plugins included   | All of them, plugins included                                    |
| Feature detail | LGV: a drawer. CGV: a dialog      | Opens in a drawer               | Opens in a drawer                                                |
| Undo           | No                                | Ctrl+Z, while the app has focus | Ctrl+Z                                                           |
| Sessions       | Your page stores them             | Your page stores them           | Save, import, export, plus local autosave                        |
| URLs           | The page owns the URL             | The page owns the URL           | Reads [URL params](/docs/urlparams) like `&loc=` and `&session=` |

To store a session yourself, save what `onSessionChange` passes you and give it
back as `session`
([example](https://jbrowse.org/storybook/lgv/session-persistence/)), or put it
in your page's URL
([example](https://jbrowse.org/storybook/lgv/session-in-url/)).

For Python or R, [](/docs/jbrowse_anywidget) and [](/docs/jbrowser) wrap the
same views.

## Non-React hosts

Every package also exports a function that draws the view into an element you
give it, with no JSX: `createLinearGenomeView`, `createCircularGenomeView` and
`createApp`. The [Python](/docs/jbrowse_anywidget) and [R](/docs/jbrowser)
widgets are built on these, and the vanillajs rows of the
[bundler examples](#bundler-examples) show each one on a plain `<script>` page.

They take the callbacks below, and:

| Callback           | Fires with                                                                                                                  |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `onError`          | the error when the view cannot be built, which your call does not throw. `createApp` returns a promise that rejects instead |
| `onPluginsUpdated` | `createApp` only: the new plugin set, for remounting the app on it                                                          |

## Hearing back from it {#callbacks}

The three components and their `create*` functions take the same callbacks:

| Callback           | Fires with                                                                                                |
| ------------------ | --------------------------------------------------------------------------------------------------------- |
| `onLocationChange` | the visible region, as the user pans or zooms (a list, one per view, from the app; not the circular view) |
| `onFeatureSelect`  | the clicked feature, and its `trackId`                                                                    |
| `onSessionChange`  | the session as plain JSON, once at launch and after each change a saved session keeps                     |

A component that renders `<JBrowseApp>`, `<JBrowseLinearGenomeView>` or
`<JBrowseCircularGenomeView>` itself passes them to `useSessionObservers`, from
the same package.

### Handle a feature click yourself {#feature-clicks}

A click on a feature opens JBrowse's details panel and calls `onFeatureSelect`.
To show the feature your own way, turn the panel off:

<!-- include: products/jbrowse-react-linear-genome-view/examples-site/src/examples/FeatureClick.tsx -->

```tsx
import { useState } from 'react'

import { LinearGenomeView } from '@jbrowse/react-linear-genome-view2'

const assembly = {
  name: 'volvox',
  uri: 'https://jbrowse.org/genomes/volvox/volvox.2bit',
}

const tracks = [
  {
    trackId: 'volvox_gff3',
    name: 'Volvox genes',
    uri: 'https://jbrowse.org/code/jb2/main/test_data/volvox/volvox.sort.gff3.gz',
  },
]

interface Clicked {
  name?: string
  type?: string
  start: number
  end: number
}

export default function FeatureClick() {
  const [clicked, setClicked] = useState<Clicked>()
  return (
    <div>
      <p>
        {clicked
          ? `${clicked.type} ${clicked.name}, ${clicked.start + 1}-${clicked.end}`
          : 'Click a gene'}
      </p>
      <LinearGenomeView
        assembly={assembly}
        tracks={tracks}
        view={{ loc: 'ctgA:1-20,000', tracks: ['volvox_gff3'] }}
        configuration={{ formatDetails: { show: false } }}
        onFeatureSelect={feature => {
          setClicked(feature as Clicked)
        }}
      />
    </div>
  )
}
```

To open a web page instead, call `window.open` from `onFeatureSelect`.

## Driving it from your code

`createViewState` takes the view to open as `view`, written with the same fields
a config or a link uses ([](/docs/automating#what-a-view-takes)): where it opens
and which tracks it shows, with any of the view's own settings beside them. An
embedded view shows the loading spinner while the assembly loads:

```js
const state = createViewState({
  assembly,
  tracks,
  view: {
    loc: 'chr1:1,000-2,000',
    tracks: ['genes'],
    highlight: ['chr1:1,500-1,600'],
    header: { show: false },
  },
})
```

- **`location` and `highlight`** are shorthands for `view.loc` and
  `view.highlight`, and the only two that also apply over a `defaultSession` or
  a restored `session`. `view` is the default session's view, so passing it with
  `defaultSession` is an error.
- **Merge a part's settings, not only the view's.** Spreading a caller's view
  over yours replaces `header` whole, so one that sets only
  `header: { overview: { show: false } }` turns your hidden header back on.
  After the spread, write `header: { show: false, ...callerView.header }`.
- **A `tracks` entry in `view` can be an object** with settings beside its
  `trackId`, under the names
  [`config.json` uses](/docs/config_guides/tracks#keep-a-change-made-in-the-track-menu):
  `{ trackId: 'genes', height: 250, encoding: { color: 'strand' } }`.

### Several genomes, or a hosted one

- **`assemblies: [...]`** in place of `assembly` loads several genomes, for a
  track that spans them, such as a synteny track. The linear view opens on
  `view.assembly`, else the first. The circular view draws them all, in order.
- **`jbrowseHub: 'hg38'`** in place of `assembly` fetches that genome from
  [genomes.jbrowse.org](https://genomes.jbrowse.org), by UCSC name or GenArk
  accession, with its aliases, track catalog and gene-name search. So
  `view: { loc: 'BRCA1' }` works, and `tracks` adds your own files beside the
  hosted ones.
  - The genome is fetched, so pass it to `<LinearGenomeView>`,
    `useCreateViewState` or `createViewStateAsync`. `createLinearGenomeView`
    takes the same name as its `assembly`.
  - The circular view takes a list, `jbrowseHub: ['hg38', 'mm39']`, for two
    genomes on one circle.

### Data held in memory

`localFiles`, a `name -> bytes` map, serves a notebook kernel, an R session or
any page whose data has no URL, with no web server and no CORS. `tracks` then
refers to a name as if it were a URL.

Name an index after its file (`peaks.bed.gz` and `peaks.bed.gz.tbi`), and only
the bytes the view needs are read.

### Menu bar and height

- **`menuBar`**, given as `{ show: true }`, draws a `File` menu above the linear
  view, with **Open track...** and **Open connection...**. It is off by default.
- **`disableAddTracks`** empties that menu, and removes the ways to add a track
  from the track selector.
- **`height`** sets the view's height, as any CSS height. It replaces the older
  `drawerViewHeight`.

## Build your own

[`@jbrowse/display-ui/embed`](https://jbrowse.org/storybook/byo/) holds the
blocks of a view you draw yourself. `createViewState` builds the engine, and
these draw it:

- **`EmbedProvider`** wraps the page. It mounts `DisplayUIProvider` (the plain,
  Material-free overlays a track draws while it loads or fails), the theme
  palette and `Notifications`. `overlays` replaces part of the plain set, and
  `chrome="material"` keeps JBrowse's own Material UI chrome.
- **`EngineBoundary`** wraps the component that calls `useCreateViewState` and
  draws a build that throws, such as a hub genome that does not exist.
- **`TrackStack`** draws a view's tracks and handles pan and zoom. `Track`,
  `Scalebar`, `Gridlines`, `LocationBox`, `Legend`, `ResizeHandle` and the rest
  are the pieces to place beside it.
- **The view's own methods** serve controls you draw: `view.search(query)`
  returns a name search's hits as rows with a `pick`, `view.showFiles(files)`
  opens a file picker's selection as tracks, and `view.setHighlights([...])`
  takes highlights written as a session's `highlight` writes them.

Install them as direct dependencies. Under pnpm a package your code imports must
be in your own `package.json`, and `mobx-react` is needed to write an `observer`
component:

```bash
pnpm add @jbrowse/react-linear-genome-view2@next @jbrowse/display-ui@next @jbrowse/core@next mobx mobx-react react react-dom
```

- **Versions:** the `next` tag is the v5 release candidate, and `latest` is v4,
  which has no `@jbrowse/display-ui/embed`. Pin the exact version.
- **Plugins:** an example that imports a `@jbrowse/plugin-*` package needs that
  package added the same way.
- **Examples ahead of npm:** the [examples](https://jbrowse.org/storybook/byo/)
  build from the main branch. The package's `.d.ts` shows what a release
  exports.

### Sizing the tracks

Each track takes the `height` in its `displayDefaults`, and one with more rows
than fit scrolls inside itself. Set a height per track, add a `ResizeHandle` so
the reader can drag, and put the `TrackStack` in a container that grows with its
content, since the stack hides what overflows it.

### Keeping an existing config

A track list from `JBrowseLinearGenomeView` moves over as it is. The `uri`
shorthand is expanded only on a track with no `adapter`, so a track written in
full goes to `createViewState` unchanged.

## A picture first, then the view {#static-first-paint}

An embedded view shows an empty box until its JavaScript, its assembly and its
first track have all arrived. A screenshot of the view, a poster, can paint with
the page instead, and the live view takes over once it has drawn.

Each package has a live example with the full source:
[LGV](https://jbrowse.org/storybook/lgv/static-first-paint/),
[CGV](https://jbrowse.org/storybook/cgv/static-first-paint/),
[app](https://jbrowse.org/storybook/app/static-first-paint/) and
[build your own](https://jbrowse.org/storybook/byo/static-first-paint/). In the
last, `PosterFirst` from `@jbrowse/display-ui/embed` does everything below but
the screenshot.

- **Shoot the poster from the view itself**, at the width the embed will have.
  `waitForJBrowseReady` from `@jbrowse/capture` holds until every track has
  drawn. A `jb2export` figure has no toolbar and uses different fonts, so the
  page would jump when the live view replaced it.
- **Load the engine when the box nears the viewport**, with an
  `IntersectionObserver` and a dynamic `import()` (`React.lazy`), so each embed
  on a long page starts as the reader scrolls to it.
- **Destructure what each `import()` returns**
  (`const { X } = await import('pkg')`). Otherwise a bundler keeps every export,
  and may load those modules on page load.
- **Keep the poster up until the view reads ready.** Wait for
  `[data-app-phase="ready"]` with `data-app-views` above 0, then two animation
  frames. A failed load reads ready too, so an error still reaches the reader.
- **Make the loading view `inert`**, so keyboard focus and screen readers stay
  out of a view nobody can see yet.
- **Hide the loading view with `opacity: 0`.** The LGV, CGV and app components
  set `all: initial` on their root to keep the host page's CSS out. That also
  resets an inherited `visibility`, so under `visibility: hidden` the loading
  scrim shows through the poster.
- **Crop the poster on a narrower screen**, since the view keeps its height at
  any width. Give the poster `width: 100%`, the height it was shot at,
  `object-fit: cover`, and an `object-position` of `left top` for a linear view
  or `center top` for the circle.

The function that shoots each example's poster from its built page, with
`launchBrowser` and `waitForJBrowseReady` from `@jbrowse/capture`:

<!-- include: packages/browser-test-utils/src/examplesPoster.ts#shoot -->

```ts
const browser = await launchBrowser()
try {
  const page = await browser.newPage()
  await page.setViewport({ width: 1400, height: 900, deviceScaleFactor: 2 })
  await page.goto(url)
  await waitForJBrowseReady(page)
  // the page takes its old poster down once the view has drawn
  await page.waitForFunction(
    s => !document.querySelector(`${s} img`),
    {},
    embed,
  )
  const element = await page.$(embed)
  if (!element) {
    throw new Error(`no ${embed} on ${url}`)
  }
  await element.screenshot({ path: out })
  const box = await element.boundingBox()
  return { width: Math.round(box!.width), height: Math.round(box!.height) }
} finally {
  await browser.close()
}
```

## The RPC worker {#the-rpc-worker}

By default a component fetches and parses data on the main thread, where a deep
BAM can stall the rest of the page. Pass `makeWorkerInstance`, a factory for the
package's own worker, to run that work in web workers as JBrowse Web does
([example](https://jbrowse.org/storybook/lgv/web-worker/)):

- **Vite**: import `RpcWorker` from
  `@jbrowse/react-linear-genome-view2/esm/rpcWorker?worker` and pass
  `makeWorkerInstance: () => new RpcWorker()`. Vite 6 and later also need
  `worker: { format: 'es' }`, since their default `'iife'` cannot hold the
  worker's chunks and the production build fails.
- **webpack**: pass the default export of
  `@jbrowse/react-linear-genome-view2/esm/makeWorkerInstance`, and set
  `output.publicPath: 'auto'` so the worker finds its URL.

The worker loads each plugin from its `definition`, so pass the records
`loadPlugins` returns, not bare classes. A Vite worker is a module worker, which
runs a UMD plugin with `eval`: the plugin's host must send CORS headers, and a
Content-Security-Policy must allow `'unsafe-eval'`.

A worker that fails to start moves the component to the main thread, with a
console warning saying why.

## Bundler examples

| Package                              | Bundler   | Demo                                            | Source                                                                              |
| ------------------------------------ | --------- | ----------------------------------------------- | ----------------------------------------------------------------------------------- |
| @jbrowse/react-app2                  | next.js   | [demo](https://jbrowse.org/demos/app-nextjs)    | [source](https://github.com/GMOD/jbrowse-react-app-nextjs-demo)                     |
| @jbrowse/react-app2                  | vite      | [demo](https://jbrowse.org/demos/app-vite)      | [source](https://github.com/GMOD/jbrowse-react-app-vite-demo)                       |
| @jbrowse/react-app2                  | rsbuild   | [demo](https://jbrowse.org/demos/app-rsbuild)   | [source](https://github.com/GMOD/jbrowse-react-app-rsbuild-demo)                    |
| @jbrowse/react-app2                  | vanillajs | [demo](https://jbrowse.org/demos/app-vanillajs) | [source](https://github.com/GMOD/jbrowse-react-app-vanillajs-demo)                  |
| @jbrowse/react-linear-genome-view2   | vite      | [demo](https://jbrowse.org/demos/lgv-vite)      | [source](https://github.com/GMOD/jbrowse-react-linear-genome-view-vite-demo)        |
| @jbrowse/react-linear-genome-view2   | rsbuild   | [demo](https://jbrowse.org/demos/lgv-rsbuild)   | [source](https://github.com/GMOD/jbrowse-react-linear-genome-view-rsbuild-demo)     |
| @jbrowse/react-linear-genome-view2   | next.js   | [demo](https://jbrowse.org/demos/lgv-nextjs)    | [source](https://github.com/GMOD/jbrowse-react-linear-genome-view-nextjs-demo)      |
| @jbrowse/react-linear-genome-view2   | vanillajs | [demo](https://jbrowse.org/demos/lgv-vanillajs) | [source](https://github.com/GMOD/jbrowse-react-linear-genome-view-vanillajs-demo)   |
| @jbrowse/react-circular-genome-view2 | vanillajs | [demo](https://jbrowse.org/demos/cgv-vanillajs) | [source](https://github.com/GMOD/jbrowse-react-circular-genome-view-vanillajs-demo) |
| @jbrowse/react-circular-genome-view2 | next.js   | [demo](https://jbrowse.org/demos/cgv-nextjs)    | [source](https://github.com/GMOD/jbrowse-react-circular-genome-view-nextjs-demo)    |
| @jbrowse/display-ui (build your own) | vite      | [demo](https://jbrowse.org/demos/byo-vite)      | [source](https://github.com/GMOD/jbrowse-build-your-own-vite-demo)                  |

## See also

- [](/docs/tutorials/embed_linear_genome_view)
- [](/docs/jbrowse_anywidget): Python equivalent
- [](/docs/jbrowser): R/Shiny equivalent
