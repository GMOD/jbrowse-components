---
title: Theming
description: Customizing JBrowse colors and theme via config
guide_category: Advanced topics
---

For a plugin author whose component or display should follow the user's theme.
To set the colors of your own site, see the
[coloring/theming config guide](/docs/config_guides/theme).

JBrowse extends
[MUI theming](https://mui.com/material-ui/customization/theming/) with more
palette colors, listed below, which a config sets in `configuration.theme`.

## Built-in palettes

- `default` - config-supplied colors merged with the stock defaults
- `stock` - the stock JBrowse palette
- `minimal` - greyscale chrome

Each of these has a light and a dark mode. A palette lists its colors once, and
adds a `dark` entry for the ones that have to differ in dark mode.

A user picks a palette and a mode separately in the Preferences dialog. On the
session:

| Read                 | For                                                     |
| -------------------- | ------------------------------------------------------- |
| `themeName`          | the palette                                             |
| `themeMode`          | the user's choice: `light`, `dark` or `system`          |
| `effectiveThemeMode` | that choice with `system` resolved to `light` or `dark` |
| `themeIsDark`        | what is drawn, since a palette can be fixed to one mode |

`setThemeMode` changes the mode and leaves the palette alone.

## Custom palette properties

The custom palette properties extend MUI's standard
`primary`/`secondary`/`error`/etc. Every key below is optional in a config
theme; anything you don't set keeps its preset value.

<!-- BEGIN GENERATED PALETTE_KEYS -->

<!-- prettier-ignore -->
| Key | Type | Used for |
| --- | --- | --- |
| `stopCodon` | `string` | Stop codon in gene/CDS tracks |
| `startCodon` | `string` | Start codon in gene/CDS tracks |
| `codonNonsynonymous` | `string` | MAF codon view: the species' amino acid differs from the reference |
| `codonSynonymous` | `string` | MAF codon view: the codon differs but the amino acid does not |
| `codonStop` | `string` | MAF codon view: a stop the reference codon is not |
| `coverage` | `string` | Coverage histogram fill |
| `insertion` | `string` | Insertion markers in alignments |
| `softclip` | `string` | Soft-clipped bases (clipped bases retained in the read) |
| `skip` | `string` | Skipped regions, such as introns in RNA-seq reads |
| `hardclip` | `string` | Hard-clipped bases (clipped bases removed from the read) |
| `deletion` | `string` | Deletion markers in alignments |
| `mafGap` | `string` | MAF alignment-gap cells, where a species has no base |
| `readOverlap` | `string` | Span where two segments of one molecule both align (view-as-pairs / chains), at least one of them a split or supplementary segment |
| `readMateOverlap` | `string` | Span where the two mates of a pair both align (view-as-pairs / chains): the fragment is shorter than two reads |
| `readThroughHidden` | `string` | A split-read connector joining two segments across a segment of the read the view never fetched |
| `modificationFwd` | `string` | Base modifications on the forward strand |
| `modificationRev` | `string` | Base modifications on the reverse strand |
| `mutedSnpBase` | `string` | SNP bases muted when show-modifications coloring is on |
| `missingData` | `string` | MAF bridged-row fill where a species has no alignment |
| `gridlineMinor` | `string` | Minor vertical gridlines behind the genome |
| `gridlineMajor` | `string` | Major vertical gridlines behind the genome |
| `plotGridlineMinor` | `string` | Minor coordinate gridlines inside a plot area, e.g. the dotplot's. Lighter than the genome gridlines above: a 2D grid crosses itself, so it lays down far more ink at the same alpha than one running behind a linear genome |
| `plotGridlineMajor` | `string` | Major coordinate gridlines inside a plot area. See plotGridlineMinor |
| `regionBoundary` | `string` | Line marking a chromosome or region boundary, well above both plot gridline weights: it is the landmark the coordinates hang off, so it has to stay readable as a boundary on a plot that also draws a full grid |
| `regionSeparator` | `string` | Opaque bar between two displayed regions of a linear genome view. Opaque because it paints over track data on both sides and has to mask it |
| `tableBorder` | `string` | Cell and header rules in JBrowse's own tables, e.g. the track table |
| `featureHover` | `string` | Hover shading over a single feature |
| `featureHoverStrong` | `string` | Hover shading over a feature group, e.g. a linked-read chain |
| `featureSelected` | `string` | Border accent around the click-selected feature |
| `featureDescription` | `string` | Feature description labels, e.g. gene descriptions |
| `featureConnector` | `string` | Intron lines, strand chevrons and strand arrows in feature tracks |
| `variantCall` | `string` | A variant call's junction line in the breakpoint split view |
| `accent` | `string` | The primary color where it marks something on the page's own ground, such as a checked box or a selected row. `primary.main` in light mode, and the secondary text color in dark mode, where a midnight primary vanishes |
| `tertiary` | `PaletteColor` | Accordion headers and some toolbar chrome |
| `quaternary` | `PaletteColor` | Secondary floating-action-button background |
| `highlight` | `PaletteColor` | Selection highlights |
| `textHighlight` | `PaletteColor` | Text-match highlight behind search hits |
| `bases` | `object` | Per-base colors for sequence and SNP rendering |
| `bases.A` | `PaletteColor` | Adenine |
| `bases.C` | `PaletteColor` | Cytosine |
| `bases.G` | `PaletteColor` | Guanine |
| `bases.T` | `PaletteColor` | Thymine |
| `bases.N` | `PaletteColor` | N / ambiguous base |
| `frames` | `Frames` | Reading-frame coloring outside CDS, indexed 1..3 and -1..-3 |
| `framesCDS` | `Frames` | Reading-frame coloring within CDS, indexed 1..3 and -1..-3 |
| `alignmentFill` | `AlignmentFill` | Read fills keyed by the `insertSizeAndOrientation` levels they paint: `read`, `RL`, `LL`, `RR`, `mateUnmapped`, and the plain fill's `secondary` |

<!-- END GENERATED PALETTE_KEYS -->

The `frames` / `framesCDS` tuples are indexed by reading frame — `1`/`2`/`3`
forward and `-1`/`-2`/`-3` reverse, which is why slot 0 is unused.

Defaults for the `string`-valued feature colors, generated from the
`#color`-tagged definitions in `packages/core/src/ui/palette.ts` (the
`insertion`/`softclip`/`hardclip` indicators are tagged under a separate
`alignments-indicators` group):

<!-- BEGIN GENERATED COLOR_TABLE theme-colors -->

<!-- prettier-ignore -->
| Color | Name | Value | Description |
| --- | --- | --- | --- |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:goldenrod;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="goldenrod"></span> | Feature (default) | `goldenrod` | A feature with no `color` slot and no BED itemRgb |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#357089;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#357089"></span> | UTR (default) | `#357089` | The untranslated ends of a gene glyph when no `utrColor` slot is set |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#e22;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#e22"></span> | Stop codon | `#e22` | Stop codon in gene/CDS tracks |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#3e3;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#3e3"></span> | Start codon | `#3e3` | Start codon in gene/CDS tracks |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#808080;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#808080"></span> | Deletion | `#808080` | Deletion markers in alignments |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#009a8a;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#009a8a"></span> | Skip (intron) | `#009a8a` | Skipped regions such as introns in RNA-seq reads |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#c8c8c8;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#c8c8c8"></span> | Base modification (fwd) | `#c8c8c8` | Base modifications on the forward strand |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#c8dcc8;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#c8dcc8"></span> | Base modification (rev) | `#c8dcc8` | Base modifications on the reverse strand |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#888;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#888"></span> | Muted SNP base | `#888` | SNP bases muted when show-modifications coloring is on |

<!-- END GENERATED COLOR_TABLE theme-colors -->

## Exported color constants

A few colors are plain `const` strings outside the palette, and do not follow
the theme. These are colors a worker writes into its result, such as
methylation: following the theme would mean fetching again on every theme
change. The legend reads the same constants.

Import them from `@jbrowse/core/ui/palette`, which has no toolkit in its module
graph, or from `@jbrowse/core/ui/theme`, which re-exports the same values
alongside Material UI.

<!-- BEGIN GENERATED COLOR_TABLE theme-methylation -->

<!-- prettier-ignore -->
| Color | Name | Value | Description |
| --- | --- | --- | --- |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#ff0000;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#ff0000"></span> | methylated5mC | `#ff0000` | 5-methylcytosine, methylated |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#0000ff;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#0000ff"></span> | unmethylated5mC | `#0000ff` | 5-methylcytosine, unmethylated |
| <span style="display:inline-block;width:0.9em;height:0.9em;background-color:#ff00ff;border:1px solid #8888;border-radius:2px;vertical-align:middle" title="#ff00ff"></span> | methylated5hmC | `#ff00ff` | 5-hydroxymethylcytosine |

<!-- END GENERATED COLOR_TABLE theme-methylation -->

## Example config

```json
{
  "configuration": {
    "theme": {
      "palette": {
        "primary": { "main": "#311b92" },
        "secondary": { "main": "#0097a7" },
        "tertiary": { "main": "#f57c00" },
        "quaternary": { "main": "#d4ac0d" }
      }
    }
  }
}
```

`primary`/`secondary`/`tertiary`/`quaternary`/`highlight` accept either a full
MUI `PaletteColorOptions` object or just `{ "main": "<hex>" }`. Light/dark
variants are derived automatically.

## Reading colors from a display

The session has the resolved colors in two forms:

- **`session.palette`** (`JBrowsePalette`), plain strings for drawing. It can be
  sent to a worker.
- **`session.theme`**, the MUI `Theme`, for MUI components.

Build a display's colors in a **model getter** over `session.palette`, and read
that getter from `renderState`. MAF's:

<!-- include: plugins/maf/src/LinearMafDisplay/stateModel.ts#colorPalette -->

```ts
get colorPalette(): MafColorPalette {
  return getMafColorPalette(getPaletteHost(self).palette)
},
```

Do **not** set the colors from a React `useEffect`. SVG export and the worker
have no component to run it, so they would draw with no palette.

SVG export uses the theme picked in its dialog,
[not the session's](/docs/developer_guides/svg_export#colors-fonts-and-live-figures).

## Adding theme colors in plugins

The palette's keys are defined in `@jbrowse/core`. In a plugin of your own, use
the nearest one from the table above, or give your display a
[color slot](/docs/config_guides/slot_types#color) that a user can set.

To add one to JBrowse itself, edit `packages/core/src/ui/palette.ts`, following
`modificationFwd`:

- Declare the field on `StringColors`.
- Tag it with `#color <group> | <label> | <description>`, which adds its row to
  these guides.
- Give it a value in `lightStringColors`, and in `darkStringColors` if dark mode
  needs another.
- If a worker writes the color into its result, declare a plain `const` instead.

## See also

- [Config guide: coloring/theming](/docs/config_guides/theme)
- [](/docs/developer_guides/simple_plugin)
