# JBrowse branding

Standard JBrowse logo files. Copy files from here when you need a logo somewhere
else.

## Which file to use

Pick a layout:

| Layout     | Use it for                                  | PNG widths (px)      |
| ---------- | ------------------------------------------- | -------------------- |
| Icon       | Places where the name "JBrowse" is nearby   | 256, 512, 1024, 2048 |
| Horizontal | Page headers, READMEs and other wide spaces | 700, 1400, 2800      |
| Stacked    | Slides, posters and other square spaces     | 512, 1024, 2048      |
| Small icon | Icons 48 px and below, such as favicons     | 16, 32, 48           |

Then pick a color:

| Layout     | Color                                                      | Light                                                                  | Grayscale                                                                      | Black                                                                  |
| ---------- | ---------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| Icon       | [jbrowse-logo](svg/jbrowse-logo.svg)                       | [jbrowse-logo-light](svg/jbrowse-logo-light.svg)                       | [jbrowse-logo-grayscale](svg/jbrowse-logo-grayscale.svg)                       | [jbrowse-logo-black](svg/jbrowse-logo-black.svg)                       |
| Horizontal | [jbrowse-logo-horizontal](svg/jbrowse-logo-horizontal.svg) | [jbrowse-logo-horizontal-light](svg/jbrowse-logo-horizontal-light.svg) | [jbrowse-logo-horizontal-grayscale](svg/jbrowse-logo-horizontal-grayscale.svg) | [jbrowse-logo-horizontal-black](svg/jbrowse-logo-horizontal-black.svg) |
| Stacked    | [jbrowse-logo-stacked](svg/jbrowse-logo-stacked.svg)       | [jbrowse-logo-stacked-light](svg/jbrowse-logo-stacked-light.svg)       | [jbrowse-logo-stacked-grayscale](svg/jbrowse-logo-stacked-grayscale.svg)       | [jbrowse-logo-stacked-black](svg/jbrowse-logo-stacked-black.svg)       |
| Small icon | [jbrowse-logo-small](svg/jbrowse-logo-small.svg)           |                                                                        |                                                                                |                                                                        |

- **Color** is the default. Use it on white or light backgrounds.
- **Light** is gray and white, for dark or colored backgrounds. Don't use it on
  white, where it is hard to see.
- **Grayscale** is shades of gray, for light backgrounds where color isn't
  wanted, such as grayscale printing.
- **Black** is a single color, for printing with one ink and for methods that
  can't do shades, such as embroidery, engraving and stamps. To print it in
  another color, change the one `fill` in the file.

The small icon leaves out the smallest arc, which is too faint to see at small
sizes, and has tighter margins.

Use the SVG where you can, and a PNG from [png/](png/) where SVG isn't
supported. All files have a transparent background. The icons are square. In
every file the logo is centered, and all files of a layout are the same size
with the logo in the same place, so you can swap colors without anything moving.

## Lettering

The lettering in the horizontal and stacked logos is Optima Bold, converted to
outlines, so it looks the same whether or not Optima is installed.

## Logo colors

The icon is five arcs, from largest to smallest:

| Part         | Color     | Light     | Grayscale |
| ------------ | --------- | --------- | --------- |
| Largest arc  | `#0D233F` | `#FFFFFF` | `#000000` |
| Second arc   | `#135560` | `#E6E6E6` | `#333333` |
| Third arc    | `#721E63` | `#CCCCCC` | `#4D4D4D` |
| Fourth arc   | `#FFB11D` | `#B3B3B3` | `#666666` |
| Smallest arc | `#DADADA` | `#999999` | `#808080` |
| Lettering    | `#0D233F` | `#FFFFFF` | `#1A1A1A` |

The black logos are all `#000000`.

## Updating the files

The SVGs are the source files. Don't edit the PNGs by hand. After changing an
SVG, regenerate them from the root of the repo:

```sh
pnpm export-branding
```

To add a logo or a PNG size, update `exportSizes` in
[scripts/exportBranding.ts](../scripts/exportBranding.ts).

The export fails if an SVG contains text, because the renderer would leave it
out. If you change the lettering, set it in Optima Bold and then convert it to
outlines, for example with Inkscape:

```sh
inkscape logo.svg --export-text-to-path --export-plain-svg --export-filename=logo.svg
```
