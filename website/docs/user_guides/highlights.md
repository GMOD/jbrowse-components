---
title: Highlights
description: Marking genomic regions and returning to them
guide_category: General usage
---

A highlight is a translucent band over a genomic region. Every linear genome
view (LGV) and dotplot showing the region's assembly draws it, and the session
saves it, so a shared link contains it. The highlight list, opened from **Tools
→ Highlights** or **Highlights → Open highlight list** in an LGV's menu, holds
every highlight with a link back to it.

<Figure caption="Three labeled highlights over the beta-globin cluster, each band a different color." src="/img/highlights_beta_globin.png"/>

## Making a highlight

- Drag across the scalebar at the top of an LGV and pick **Highlight region**.
- On a dotplot, drag a rectangle and pick **Highlight region**: the horizontal
  span bands the horizontal axis and the vertical span the vertical one.
- Press `Ctrl`/`Cmd` + `Shift` + `D` to highlight the region in view.
- Import a BED or TSV file from the highlight list's menu.
- Pass them in a URL, a session or code, [below](#setting-highlights-in-code).

<Figure caption="Drag across the top of an LGV and pick 'Highlight region.'" src="/img/highlight_list_create.png"/>

<Video src="/media/ui/highlight_region.mp4" caption="A span highlighted from the scalebar, named in the highlight list, and returned to from the list's link." />

## The highlight list

- The link in the Location column navigates the focused LGV on that assembly, or
  opens one, zoomed out a little for context. `Ctrl`/`Cmd` + `Shift` + `M`
  navigates to the newest highlight.
- Click a Label cell and type to name a highlight. **Highlights → Show highlight
  labels in all views** in an LGV's menu shows or hides the names on the bands.
- The Color column sets a band's color. Tick rows to recolor or delete several
  at once.

<Figure caption="A label typed into the highlight list names the band on the LGV." src="/img/highlight_list_edit_label.png"/>

## Showing, hiding and removing

**Show highlights in all views**, under **Highlights** in an LGV's menu, hides
or shows the bands in every view at once. A dotplot has the same switch at the
top of its menu, and the list has it in its menu. Making or recoloring a
highlight shows them again.

A band's chip menu has **Dismiss highlight**. In the list, tick rows and press
the delete icon.

## Export and import

Export writes the ticked highlights, or all of them:

- **BED:** one file per assembly, 0-based starts, no colors.
- **TSV:** one file with `assembly_name` and `color` columns, 1-based starts.

Import reads either and adds to the list; a BED file takes the assembly picked
in the dialog.

## Setting highlights in code

Each form below takes a locstring or an object; an object adds `color` (used
as-is, alpha included) and `label`, and an entry without `assemblyName` takes
the view's assembly.

**In a URL**, [`&highlight=`](/docs/urlparams#highlight) beside `&assembly=` and
`&loc=`, several separated by spaces (`%20`):
[live link](https://jbrowse.org/code/jb2/main/?config=test_data/volvox/config.json&assembly=volvox&loc=ctgA:1-20000&highlight=ctgA:5000-8000%20ctgA:12000-13000).

```text
&assembly=volvox&loc=ctgA:1-20000&highlight=ctgA:5000-8000
&highlight={"refName":"ctgA","start":5000,"end":8000,"color":"rgba(240,128,128,0.3)","label":"my region"}
```

**In a session spec or `defaultSession`**, as `highlight` on a view. The dotplot
takes the same key ([dotplot highlights](/docs/urlparams#dotplot-highlights)):

```json
{
  "views": [
    {
      "type": "LinearGenomeView",
      "assembly": "volvox",
      "loc": "ctgA:1-20000",
      "highlight": ["ctgA:5000-8000"]
    }
  ]
}
```

**In a saved session**, the session's `highlights` list, where each entry names
its assembly:

```json
"highlights": [
  { "assemblyName": "volvox", "refName": "ctgA", "start": 5000, "end": 8000, "label": "my region" }
]
```

**In an embedded LGV or from a plugin**, `highlight` in `createViewState` at
launch ([](/docs/embedded_components)). After that:

- `session.addHighlight` takes an object like the one above.
- `session.setHighlights` replaces the list (`[]` clears it).
- `removeHighlight` and `updateHighlight` take an entry of `session.highlights`.
- A view's `highlights` lists the ones on the assemblies the view displays.

The [BaseSessionModel reference](/docs/models/basesessionmodel) has the rest.
