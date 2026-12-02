---
id: tree-sidebar
title: "@jbrowse/tree-sidebar"
description: "Shared tree sidebar component for multi-sample displays"
---

Auto-generated from exported functions tagged `#api` in the source. See
[imports and re-exports](/docs/developer_guides/imports_and_reexports) for how to
import these from a plugin.

## registerRowArrangementWidget

Registers the drawer widget the row displays' "Edit colors/arrangement..."
row opens. The wiggle plugin calls it once; the variant display opens it by
name.

```ts
import { registerRowArrangementWidget } from '@jbrowse/tree-sidebar/rowArrangementWidget'

function registerRowArrangementWidget(pluginManager: PluginManager): void
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/packages/tree-sidebar/src/rowArrangementDrawer/index.ts)
