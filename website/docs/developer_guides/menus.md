---
title: Menus
description:
  Add items to the application menu bar, the track menu, and track context menus
guide_category: Plugins
---

Every menu holds a `MenuItem[]`. Which call adds to it depends on the menu:

<!-- prettier-ignore -->
| Menu | From | Call |
| --- | --- | --- |
| app menu bar | the plugin's `configure()` | [`rootModel.appendToMenu`](#adding-a-top-level-menu) |
| track menu of your own display | the display's state model | [redefine `trackMenuItems()`](#adding-track-menu-items) |
| any menu of a display or view another plugin owns | the plugin's `install()` | [`addDisplayMenuItems`, `addViewMenuItems`](#adding-track-context-menu-items) |
| a track's menu in the track selector, whether or not the track is open | the plugin's `install()` | [`addExtraTrackMenuItems`](/docs/developer_guides/extension_points#core-extratrackmenuitems) |

## Adding a top-level menu

JBrowse Web, Desktop and React App have `File`, `Add`, `Tools` and `Help`.
`appendToMenu` adds to one of them, or creates a menu of the name you give. The
embedded single-view components have no menu bar, and `configure()` also runs in
the worker, which has no root model, so test with `isAbstractMenuManager`:

<!-- include: plugins/spreadsheet-view/src/index.ts#plugin -->

```ts
export default class SpreadsheetViewPlugin extends Plugin {
  name = 'SpreadsheetViewPlugin'

  install(pluginManager: PluginManager) {
    SpreadsheetViewF(pluginManager)
    LaunchSpreadsheetViewF(pluginManager)
    SpreadsheetTrackMenuItemsF(pluginManager)
  }

  configure(pluginManager: PluginManager) {
    const { rootModel } = pluginManager
    // configure also runs in the worker, which has no rootModel
    if (isAbstractMenuManager(rootModel)) {
      rootModel.appendToMenu('Add', {
        label: 'Spreadsheet view',
        icon: ViewComfyIcon,
        onClick: (session: AbstractViewContainer) => {
          void session.launchView('SpreadsheetView', {})
        },
      })
    }
  }
}
```

<Figure src="/img/top_level_menus.png" caption="The `Add` menu opens a view from the UI, and a plugin can add an entry here for its own view type."/>

[Root model menu API](#root-model-menu-api) lists the other calls.

## Adding track menu items

A track's menu collects `trackMenuItems()` from its displays. It is a method, so
capture the super version and spread its result
([super-capture pattern](/docs/developer_guides/mst_patterns#self-over-this-in-views)).
This is for a display you define yourself:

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

## Adding track context-menu items

Right-clicking a linear track opens `contextMenuItems()`, which can depend on
the feature under the pointer.

<Figure src="/img/linear_align_ctx_menu.png" caption="The context menu for a feature right-clicked on a LinearAlignmentsDisplay track."/>

`addDisplayMenuItems` adds to a menu of a display you do not own, and
`addViewMenuItems` to a menu of a view:

<!-- include: plugins/dotplot-view/src/DotplotReadVsRef/index.ts#contextMenu -->

```ts
export default function DotplotReadVsRefMenuItem(pluginManager: PluginManager) {
  addDisplayMenuItems(pluginManager, 'LinearAlignmentsDisplay', {
    menu: 'contextMenuItems',
    group: LAUNCH_LABEL,
    // Offered from the read id, which the hit test returns, so the item is
    // there when the menu opens rather than a fetch later; the feature it needs
    // is resolved in the onClick (normally already in hand, since the fetch
    // rebuilds this menu).
    items: self => {
      const featureId = self.contextMenuFeatureId
      const feature = self.contextMenuFeature
      const track = getContainingTrack(self)
      return featureId === undefined
        ? undefined
        : {
            label: 'Dotplot of read vs ref...',
            icon: AddIcon,
            onClick: () => {
              withContextMenuFeature(self, featureId, feature, feat => {
                queueReadVsRefDialog({
                  node: self,
                  track,
                  feature: feat,
                  onSubmit: launchDotplotReadVsRef,
                })
              })
            },
          }
    },
  })
}
```

- **`menu`** names the method to add to, such as `contextMenuItems` or
  `trackMenuItems`.
- **`items`** receives the model and returns an item, an array, or `undefined`
  to add nothing.
- **`group`** puts the items in a submenu that several plugins can share.
  Without it, each item is a top-level row.
- **An array of names** in place of the one name adds the same items to several
  types. The menu has to exist on all of them.

## MenuItem

`MenuItem` is one of these, told apart by `type`:

<!-- BEGIN GENERATED MENU_ITEM_TYPES -->

<!-- prettier-ignore -->
| `type` | Own fields | Description |
| --- | --- | --- |
| `checkbox` | `checked`, `onClick` | a setting row with a checkbox; leaves the menu open |
| `custom` | `render` | renders arbitrary React content inline, e.g. a slider |
| `divider` | `priority` | a horizontal rule; not clickable |
| `normal` | `onClick` | an action row; the default when `type` is omitted |
| `radio` | `checked`, `onClick` | a setting row with a radio button; leaves the menu open |
| `subHeader` | `priority`, `label` | a text label for a section of a menu; not clickable |
| `subMenu` | `subMenu` | nests another `MenuItem[]`, or a function building one, to any depth |

<!-- END GENERATED MENU_ITEM_TYPES -->

Every variant except `divider` and `subHeader` also takes these:

<!-- BEGIN GENERATED MENU_ITEM_FIELDS -->

<!-- prettier-ignore -->
| Field | Type | Description |
| --- | --- | --- |
| `id` | `string` | stable identifier; keys the row, and finds it again from a test |
| `label` (required) | `React.ReactNode` | the row's text |
| `priority` | `number` | sort weight within the menu; higher sorts earlier |
| `subLabel` | `string` | secondary text under the label; prefer `withHint` in the label |
| `icon` | `React.ElementType` | any [MUI icon](https://mui.com/material-ui/material-icons/) component |
| `disabled` | `boolean` | renders the row unclickable |
| `helpText` | `string` | prose listed in the Help dialog the menu level ends in |
| `disabledHelpText` | `string` | tooltip shown when the item is disabled, in place of helpText |
| `keepMenuOpen` | `boolean` | override the dismiss-on-click rule; see `staysOpenOnClick` |
| `endAdornment` | `React.ReactNode` | arbitrary trailing content |

<!-- END GENERATED MENU_ITEM_FIELDS -->

- **A click closes the menu**, unless the row is a `checkbox` or `radio`.
  `staysOpenOnClick` returns which, for use in a test.
- **`subMenu` can be a function**, called when the submenu opens. Use it when
  building the rows means scanning the display's data. Read the field with
  `resolveSubMenu`, which accepts both forms.

## Builders

Import these from `@jbrowse/core/ui/menuItems`, which does not load React or
Material UI, so a state model can use it.

<!-- BEGIN GENERATED MENU_ITEM_BUILDERS -->

<!-- prettier-ignore -->
| Builder | Description |
| --- | --- |
| `checkboxItem` | one checkbox setting row |
| `highlightListMenuItems` | "Open highlight list", or nothing in a product without the widget |
| `makeRadioSubMenu` | a radio group wrapped in a submenu row |
| `radioItem` | one radio setting row; the singular of `radioItems` |
| `radioItems` | a radio group, one row per option |
| `showLegendCheckboxItem` | the shared "Show legend" checkbox |
| `subMenuIfAny` | a submenu row, or no row while it has nothing to hold |
| `toggleItem` | a checkbox row whose setter takes the new value |
| `TRACK_MENU_PRIORITY` | the `priority` of each shared track menu row, higher first |
| `withHint` | a row label with an aside that is only sometimes there |
| `withSubHeader` | a section heading, present only if the section is |

<!-- END GENERATED MENU_ITEM_BUILDERS -->

## Root model menu API

<!-- BEGIN GENERATED MENU_ACTIONS -->

<!-- prettier-ignore -->
| Action | Description |
| --- | --- |
| [`appendMenu(menuName)`](/docs/models/rootappmenumixin#action-appendmenu) | Add a top-level menu, if the app bar does not already have one with this name. |
| [`insertMenu(menuName, position)`](/docs/models/rootappmenumixin#action-insertmenu) | Insert a top-level menu, if the app bar does not already have one with this name. |
| [`appendToMenu(menuName, menuItem)`](/docs/models/rootappmenumixin#action-appendtomenu) | Add a menu item to a top-level menu, creating the menu if it does not exist. |
| [`insertInMenu(menuName, menuItem, position)`](/docs/models/rootappmenumixin#action-insertinmenu) | Insert a menu item into a top-level menu, creating the menu if it does not exist. |
| [`appendToSubMenu(menuPath, menuItem)`](/docs/models/rootappmenumixin#action-appendtosubmenu) | Add a menu item to a sub-menu, creating any part of the path that does not exist. |
| [`insertInSubMenu(menuPath, menuItem, position)`](/docs/models/rootappmenumixin#action-insertinsubmenu) | Insert a menu item into a sub-menu, creating any part of the path that does not exist. |

<!-- END GENERATED MENU_ACTIONS -->

- **These calls return nothing.** JBrowse merges the items each time the menu
  opens. A path that leads to something other than a submenu drops your item.
- **`position`** is an index into the rows as the menu opens, and a negative one
  counts from the end. The index is hard to know in a menu built from session
  state, so place an item with its `priority` instead: higher sorts earlier.
- **`insertMenu`** takes only a position, since top-level menus have no
  priority.

## See also

- [](/docs/developer_guides/extension_points)
- [](/docs/developer_guides/creating_display)
- [](/docs/developer_guides/pluggable_elements)
