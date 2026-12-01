---
name: lineage-colors-on-the-tree-branches
description: Color a dendrogram's branches by a row attribute where every tip below agrees, as react-msaview's `branch` channel does, so a one-population clade is one color from its split down. Waits on whether it earns its place beside the row color column.
---

# Lineage colors on the tree branches

The tree sidebar strokes every branch in `treeStroke`. Color an edge by the row
attribute all tips below share (react-msaview's `branch` channel, ggtree's
`groupClade`): one tips-up pass over `parsedTree` with `dealtValueColors`, so a
branch and its tips' bar are one color with no new key, drawn as one path per
color, exported through `rowSidebarProps`.

- **Does it earn its place?** The row color's column already marks tips; branches
  add where a population's split begins. Judge on a 1000 Genomes capture (the
  ADR-260 shoots).
- **Which slot**: following `rows.color` turns it on for every colored track; a
  `rows.axis.tree` option colors by a field it does not name; a channel needs a
  key.
- Check beside hover rings, the band strip (ADR-169) and focus.
