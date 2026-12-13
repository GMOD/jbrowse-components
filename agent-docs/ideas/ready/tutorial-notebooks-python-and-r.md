---
name: tutorial-notebooks-python-and-r
description: No tutorial teaches the notebook loop in jbrowse-anywidget and JBrowseR, computing in the kernel, showing the bytes as a track with `add_local_file` and reading back where the user panned.
---

# Tutorial: notebooks, Python and R

Nothing teaches the loop in jbrowse-anywidget and JBrowseR: compute in the kernel,
put the bytes behind a track with `add_local_file`, set `location`, read it back
after the user pans. `docs/jbrowse_anywidget.md` describes the widget and names it
the replacement for `jbrowse-jupyter`; the anywidget's `examples/` and JBrowseR's
vignettes are the runnable material. The two-way half is single-view only
(`JBrowseApp`'s `view_locations` is read-back). A forward bet: one discussion
ever. The scRNA tutorial's notebook section (`scrna_pseudobulk.md`) reads a
click back to recolor a UMAP, so a page can link it; it shows no
`add_local_file` and no pan read back.
