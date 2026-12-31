---
title: Highlights
description:
  Marking genomic regions and returning to them, and bringing over the bookmarks
  of JBrowse 4
guide_category: General usage
search_tags: bookmark bookmarks
---

A highlight is a colored band over a region. It shows in every linear genome
view (LGV) and dotplot of that genome, and is saved with the session and its
share link. **Tools → Highlights** lists every highlight, with a link back to
each.

<Figure caption="Three labeled highlights over the beta-globin cluster, each band a different color." src="/img/highlights_beta_globin.png"/>

## Making a highlight

- Drag across the scalebar at the top of an LGV and pick **Highlight region**.
- On a dotplot, drag a rectangle and pick **Highlight region**, which marks the
  region on each axis.
- Press `Ctrl`/`Cmd` + `Shift` + `D` to highlight the region in view.
- Choose **Import** in the menu of the highlight list and give it a BED or TSV
  file.
- Put them in a [URL, a session or code](#setting-highlights-in-code).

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

**Highlights → Show highlights in all views** in an LGV's menu hides or shows
every band. The menus of the dotplot and of the list have it too. Making or
recoloring a highlight shows them again.

To remove one, click the chip on its band and choose **Dismiss highlight**. To
remove several, tick them in the list and click the delete icon.

## Export and import

Export writes the ticked highlights, or all of them:

- **BED:** one file per assembly, 0-based starts, no colors.
- **TSV:** one file with `assembly_name` and `color` columns, 1-based starts.

Import reads either and adds to the list; a BED file takes the assembly picked
in the dialog.

## Bringing over bookmarks from JBrowse 4

Highlights replace the bookmarks of JBrowse 4, and JBrowse 5 does not read the
old list. Move it over with a file, which **Import** in the menu of the
highlight list then reads.

**Before you upgrade**, export the file from JBrowse 4. Open **Bookmarks** in
its **Tools** menu (**Bookmarks/highlights** in 4.3), choose **Export** in the
list's menu, and pick TSV.

**After you upgrade**, the old bookmarks are still stored in your browser:

- Open JBrowse at the address you used before.
- Open the developer tools console (F12, in JBrowse Desktop too) and run the
  code below, which copies every bookmark to the clipboard.
- Paste them into a text file named `bookmarks.tsv`.

<!-- include: packages/app-core/src/AppWidgets/GridBookmarkWidget/utils.test.ts#v4-bookmarks -->

```js
copy(
  [
    'chrom\tstart\tend\tlabel\tassembly_name\tcolor',
    ...Object.keys(localStorage)
      .filter(key => key.startsWith('bookmarks-'))
      .flatMap(key => JSON.parse(localStorage[key]))
      .map(b =>
        [
          b.refName,
          b.start + 1,
          b.end,
          b.label || '.',
          b.assemblyName,
          b.highlight || '.',
        ].join('\t'),
      ),
  ].join('\n'),
)
```

- A browser may ask you to type `allow pasting` before the console takes the
  code.
- The code keeps each bookmark's color, and JBrowse 4's **Export** does not.
- Bookmarks showed in every session, and highlights belong to one. Keep the file
  to import into another session.
- Bookmarks inside a JBrowse 4 share link are not read either.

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
