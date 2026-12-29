---
title: Coloring/theming
description:
  Customizing the application color theme, logo, and the user-preference
  defaults an instance ships with
guide_category: Appearance
search_tags: theme dark mode palette logo
---

The [`configuration`](/docs/config/jbrowseconfiguration) section of
`config.json` sets how your JBrowse looks: its colors and sizes under `theme`,
its logo, and the starting value of the settings users can change for
themselves.

## Color

`theme` takes a palette of four colors, plus `typography` and `spacing`:

```json
{
  "configuration": {
    "theme": {
      "palette": {
        "primary": { "main": "#311b92" },
        "secondary": { "main": "#0097a7" },
        "tertiary": { "main": "#f57c00" },
        "quaternary": { "main": "#d50000" }
      },
      "typography": { "fontSize": 10 },
      "spacing": 2
    }
  }
}
```

<Figure src="/img/default_theme.png" caption="The default theme."/>

<Figure src="/img/customized_theme.png" caption="The customized theme."/>

## Light and dark

A user picks two separate things in **Preferences**:

- **A theme**, which is a set of colors: Default (from config), Stock, Minimal,
  or any `extraThemes` entry. The colors you set under `theme` above are the
  default, in light and in dark.
- **Light, Dark or Follow system.** Sessions start on Light. Follow system puts
  a sun or moon in the toolbar, which switches to the other mode until the OS
  next changes.

The backgrounds, text, dividers, gridlines, coverage and hover colors all have
dark values already. A brand color does not: a deep navy that reads well on
white is nearly invisible on a dark background, so give the palette a `dark`
block with the colors to change:

```json
{
  "configuration": {
    "extraThemes": {
      "myTheme": {
        "name": "My theme",
        "palette": {
          "primary": { "main": "#311b92" },
          "dark": { "primary": { "main": "#9a86e0" } }
        }
      }
    }
  }
}
```

With `"mode": "dark"` in its palette, an `extraThemes` entry is dark only, and
the light/dark control does not apply to it. In the top-level `theme` the same
key is the starting mode, which a user's own choice overrides.

## Extra themes

`extraThemes` entries join Stock and Minimal in the Preferences theme picker,
each with the same palette keys as the top-level `theme` above. `name` is the
row the user sees:

```json
{
  "configuration": {
    "extraThemes": {
      "myTheme": {
        "name": "My theme",
        "palette": { "primary": { "main": "#311b92" } }
      }
    }
  }
}
```

## Logo

`logoLocation` replaces the JBrowse 2 logo in the top right corner with an SVG
from your server:

```json
{
  "configuration": {
    "logoLocation": { "uri": "path/to/my/custom-logo.svg" }
  }
}
```

The logo fills the toolbar height and keeps its aspect ratio up to 150px wide,
so a wide, short logo (roughly 3:1) fills the space best.

## User preference defaults

`configuration.preferences` sets the starting value of each setting in the
Preferences dialog. A user's own choice is stored in `localStorage` and wins
from then on, so these are defaults for your instance, not a lock:

```json
{
  "configuration": {
    "preferences": {
      "numberGrouping": false,
      "scrollZoom": true,
      "animationMode": "system"
    }
  }
}
```

[](/docs/config/preferencesconfigschema) lists each slot.

## Advanced

JBrowse themes through
[Material-UI](https://mui.com/material-ui/customization/theming/). A config's
`theme` and `extraThemes` take the
[`createTheme`](https://mui.com/material-ui/customization/theming/#createtheme-options-args-theme)
options that style the page:

- `palette`, with JBrowse's own `tertiary` and `quaternary` beside MUI's colors
- `typography`, `spacing`, `shape`, `breakpoints`, `shadows`, `transitions`,
  `zIndex` and `mixins`
- the `styleOverrides` and `variants` of each entry in `components`

JBrowse ignores any other key, `defaultProps` included, and names it in the
browser console. The theme an [embedded component](/docs/embedded_components) is
given in code may set all of them. Style overrides that need callback functions
come from a plugin instead
([no-build plugin guide](/docs/developer_guides/no_build_plugin)).

## See also

- [Theming (developer guide)](/docs/developer_guides/theming)
- [JBrowseConfiguration config docs](/docs/config/jbrowseconfiguration)
- [Configuring plugins](/docs/config_guides/plugins)
