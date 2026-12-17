---
title: Hierarchical track selector
description: Track grouping and display options for the hierarchical selector
guide_category: Appearance
---

Control track grouping, sorting, and collapse with `hierarchical` settings under
`configuration`. Add a `metadata` object to any track to gain filterable columns
in the track table.

Tracks appear in config.json order unless the `hierarchical` settings change it.
[](/docs/config/hierarchicalconfigschema) lists every slot; the ones people set:

```json
{
  "configuration": {
    "hierarchical": {
      "sort": {
        "trackNames": true,
        "categories": true
      },
      "defaultCollapsed": {
        "categoryNames": ["VCF"],
        "topLevelCategories": true,
        "subCategories": true
      },
      "defaultFolderCategories": ["Wiggle", "Alignments,Coverage"]
    }
  }
}
```

- **A nested category is a comma-joined path** in `categoryNames` and
  `defaultFolderCategories` (`"Wiggle,Wiggle Rendering Styles"`).
- **A user's own choice for a category overrides these defaults**, and is kept
  in their browser's local storage. Every other category follows the config.
- **Typing in the filter box opens every category** while the query is active,
  so a match inside a collapsed category or a folder still shows. Clearing the
  box restores what was collapsed.

The tree's order comes from `sort` alone; to sort tracks by any field, switch to
the table and click a column header. Users collapse or expand everything with
"Collapse all categories" / "Expand all categories" in the menu of the Tracks
row, and of each connection's group row.

<Figure caption="Every category collapsed from the Tracks row menu." src="/img/hierarchical/collapse_toplevelcategories-fs8.png"/>

<Figure caption="Collapse all categories and Expand all categories in the Tracks row menu." src="/img/hierarchical/hierarchical_user_menu-fs8.png"/>

## Folder categories (supertracks)

A folder category replaces the whole category with one row showing how many of
its tracks are on; clicking it opens a table of that category's tracks. Users
switch any category between folder and list from its context menu ("Show as
folder" / "Show as list"). Group rows (the config's own tracks and each
connection, drawn once a connection is added) cannot become folders, since
clicking a connection's row loads it. Plugins replace the folder dialog through
[`TrackSelector-folderDialog`](/docs/developer_guides/extension_points#trackselector-folderdialog).

## Track table

The track table shows all tracks as a filterable table, opened from the Tree |
Table toggle at the top of "Available tracks" or a folder's context menu. Every
top-level key of a track's `metadata` object can be a column to sort on, as in
the [cookbook's metadata track](/docs/cookbook#instance-wide-settings), and each
key that groups tracks also gets a filter chip
([](/docs/user_guides/basic_usage#filtering-tracks)).

<Figure caption="The same Available tracks drawer as a tree (left) and as a table (right). The boxed toggle switches between them." src="/img/track_selector/tree_table_toggle.png" />

Beside the name, the table shows as many columns as fit its width, with no
sideways scroll. By default those are the fields that sort tracks into groups:
category first, then kind and each metadata key with at least two values that
are each shared by two or more tracks, and no more values than half the tracks
that have one. A field of links (where tracks came from, shared or not), a
per-track description, a flag every track but one shares, or a key that only
repeats another column (a file format that always matches the kind) is left out.
When category or kind groups nothing, it still shows if at least two tracks
differ from the rest, so a small track list says what each track is. Until a
column header is clicked, the rows list in the tree's order, so the tracks of
one category sit together. The user's Manage columns choices override the
columns either way. The first three of these columns that at least half the
tracks have a value for get a filter chip under the filter box, as does any you
name in `hierarchical.table.columns`; the other grouping fields sit behind "More
filters".

Where a hub's metadata has many keys of which a few matter, name them, most
important first, with `hierarchical.table.columns`. The table shows these first,
then fills any remaining room with the fields it would pick on its own, and
gives the first three a filter chip:

```json
{
  "configuration": {
    "hierarchical": {
      "table": {
        "columns": ["metadata.assay", "metadata.biosample", "metadata.target"]
      }
    }
  }
}
```

An entry is `category`, `kind`, `description`, `adapter`, or `metadata.<key>`
for a top-level metadata key. `jbrowse validate` warns about an entry no track
in the config carries.

The kind column groups tracks by what they hold: the track type ("Alignments",
"Variant", "Quantitative") unless the track's `metadata.kind` says otherwise.
Set it where the type undersells the data, as for variants served as bigBed
features:

```json
{
  "trackId": "clinvar",
  "type": "FeatureTrack",
  "metadata": { "kind": "Variants" }
}
```

## Your own track selector

A plugin can draw its own selector in the drawer. Fill
[`Core-replaceWidget`](/docs/developer_guides/extension_points#core-replacewidget)
and render your component when `model.type` is
`HierarchicalTrackSelectorWidget`; `model.view` is the view the tracks open
into. An embedding page can put its list outside the view instead, as the
[track list example](https://jbrowse.org/storybook/lgv/track-list/) does. Either
way, `offeredTracks` from `@jbrowse/core/util/tracks` returns the tracks the
view can show, the list this selector reads, and `view.toggleTrack` opens or
closes one.

## See also

- [](/docs/user_guides/basic_usage)
- [Configuring tracks](/docs/config_guides/tracks)
