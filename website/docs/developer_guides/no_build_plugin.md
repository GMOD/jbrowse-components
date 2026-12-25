---
title: Writing a no-build plugin
description:
  Plugin without a build step, useful for jexl callbacks and simple
  modifications
guide_category: Getting started
---

A no-build plugin is one hand-edited `.js` file beside your `config.json`. It
needs no bundler and no npm install, so it suits a
[jexl function for a config callback](/docs/config_guides/customizing_feature_colors/)
or a small change to the app. It has no JSX, no TypeScript and no dependencies
beyond what JBrowse shares with plugins. For those, start from a
[plugin template](/docs/developer_guides/simple_plugin).

## Load a plugin file

You need a JBrowse Web instance, such as the one the
[quickstart](/docs/quickstart_web) builds. <!-- wiki-title-ok -->

1. Save this as `myplugin.js`, in the same folder as `config.json`:

```js
export default class MyPlugin {
  name = 'MyPlugin'

  install(pluginManager) {
    // register jexl functions, widgets and other elements here
  }

  configure(pluginManager) {
    // add menu items here
  }
}
```

2. Name it in the `plugins` array of `config.json`. `esmLoc` resolves against
   the config file:

```json
{
  "plugins": [
    {
      "name": "MyPlugin",
      "esmLoc": {
        "uri": "myplugin.js"
      }
    }
  ],
  "tracks": []
}
```

3. Reload JBrowse, and again after each edit.

## Adding a jexl callback

This goes in `install()`:

<!-- include: test_data/no_build_plugin/esmplugin.js#jexl -->

```js
// a jexl function usable from any config callback, e.g.
// "jexl:customColor(feature)" as a track's encoding.color.value
pluginManager.jexl.addFunction('customColor', feature => {
  if (feature.get('type') === 'exon') {
    return 'red'
  } else if (feature.get('type') === 'CDS') {
    return 'green'
  }
  return 'goldenrod'
})
```

A track then calls it by name:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "my_genes",
  "name": "Genes",
  "assemblyNames": ["hg19"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "https://yourhost/genes.gff.gz"
  },
  "displayDefaults": {
    "encoding": { "color": { "value": "jexl:customColor(feature)" } }
  }
}
```

## Adding a global menu item

This goes in `configure()`. It opens the widget that the
[complete example](#complete-example) registers:

<!-- include: test_data/no_build_plugin/esmplugin.js#configure -->

```js
configure(pluginManager) {
  // configure runs in the web worker too, and there is no rootModel there —
  // so guard on it before touching any menu
  if (pluginManager.rootModel) {
    // a new menu in the top toolbar, at index 4
    pluginManager.rootModel.insertMenu('Citations', 4)

    pluginManager.rootModel.appendToMenu('Citations', {
      label: 'Cite this JBrowse session',
      onClick: session => {
        const widget = session.addWidget('CiteWidget', 'citeWidget', {})
        session.showWidget(widget)
      },
    })
  }
}
```

<Figure caption="JBrowse with the no-build plugin's top-level menu item, and the widget it opens." src="/img/no_build_final.png"/>

## Importing with jbrequire

`pluginManager.jbrequire` returns a library JBrowse shares with plugins: React,
MobX, MobX-state-tree, Material UI and the `@jbrowse/core` APIs. For example,
`const { types } = pluginManager.jbrequire('@jbrowse/mobx-state-tree')`.
[](/docs/developer_guides/imports_and_reexports) says what is available.

## Complete example

This file registers the jexl function, the widget and the menu item. Without
JSX, it builds its elements with `React.createElement`:

<!-- include: test_data/no_build_plugin/esmplugin.js#plugin -->

```js
export default class MyPlugin {
  name = 'MyPlugin'
  version = '1.0'

  install(pluginManager) {
    // a jexl function usable from any config callback, e.g.
    // "jexl:customColor(feature)" as a track's encoding.color.value
    pluginManager.jexl.addFunction('customColor', feature => {
      if (feature.get('type') === 'exon') {
        return 'red'
      } else if (feature.get('type') === 'CDS') {
        return 'green'
      }
      return 'goldenrod'
    })

    const { ConfigurationSchema } = pluginManager.jbrequire(
      '@jbrowse/core/configuration',
    )
    const WidgetType = pluginManager.jbrequire(
      '@jbrowse/core/pluggableElementTypes/WidgetType',
    )
    const { ElementId } = pluginManager.jbrequire(
      '@jbrowse/core/util/types/mst',
    )
    const { types } = pluginManager.jbrequire('@jbrowse/mobx-state-tree')

    const React = pluginManager.jbrequire('react')

    const CiteWidget = () => {
      // React.createElement rather than JSX: JSX needs a build step, which is
      // the one thing a no-build plugin does not have.
      const header = React.createElement(
        'h1',
        null,
        'Cite this JBrowse session',
      )
      const content = React.createElement(
        'p',
        null,
        'Diesh, Colin, et al. "JBrowse 2: a modular genome browser with views of synteny and structural variation." Genome Biology 24, 74 (2023).',
      )

      return React.createElement('div', null, header, content)
    }

    pluginManager.addWidgetType(() => {
      return new WidgetType({
        name: 'CiteWidget',
        heading: 'Cite this JBrowse session',
        configSchema: ConfigurationSchema('CiteWidget', {}),
        stateModel: types.model('CiteWidget', {
          id: ElementId,
          type: types.literal('CiteWidget'),
        }),
        ReactComponent: CiteWidget,
      })
    })
  }

  configure(pluginManager) {
    // configure runs in the web worker too, and there is no rootModel there —
    // so guard on it before touching any menu
    if (pluginManager.rootModel) {
      // a new menu in the top toolbar, at index 4
      pluginManager.rootModel.insertMenu('Citations', 4)

      pluginManager.rootModel.appendToMenu('Citations', {
        label: 'Cite this JBrowse session',
        onClick: session => {
          const widget = session.addWidget('CiteWidget', 'citeWidget', {})
          session.showWidget(widget)
        },
      })
    }
  }
}
```

## Plugins in embedded React components

`@jbrowse/react-app2` and `@jbrowse/react-linear-genome-view2` have no
`config.json`. Declare the class in your own code and pass it in `plugins`:

<!-- include: products/jbrowse-react-app/examples-site/src/examples/InlinePlugin.tsx#usePlugin -->

```tsx
export default function InlinePlugin() {
  return (
    <JBrowse
      assemblies={assemblies}
      tracks={tracks}
      plugins={[CopyAsBedPlugin]}
      views={[
        {
          type: 'LinearGenomeView',
          assembly: 'volvox',
          loc: 'ctgA:1..50000',
          tracks: ['volvox_cram'],
        },
      ]}
    />
  )
}
```

`createViewState({ config, plugins: [MyPlugin] })` takes the same array. To
fetch a published plugin at runtime, pass on the records `loadPlugins` returns,
as [With external plugin](https://jbrowse.org/storybook/app/external-plugin/)
does.

## See also

- [](/docs/developer_guides/simple_plugin)
- [](/docs/developer_guides/pluggable_elements)
- [](/docs/developer_guides/creating_widget)
