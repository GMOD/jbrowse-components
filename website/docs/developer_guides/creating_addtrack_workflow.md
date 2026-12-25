---
title: Add-track workflows
description: Custom UI in the Add track dialog for non-standard track types
guide_category: Plugins
---

The dropdown at the top of the "Add track" panel picks a workflow: the usual
file or URL form, pasted JSON, several files at once. A plugin adds a workflow
when its tracks need a form of their own, as the multi-row track does with a box
to paste a list of files.

To add fields to the usual form for one adapter, use
[`Core-addTrackComponent`](/docs/developer_guides/extension_points#core-addtrackcomponent)
instead. To have a file extension recognized, use
[`Core-guessAdapterForLocation`](/docs/developer_guides/extension_points#core-guessadapterforlocation).

## Register the workflow

This is the multi-row workflow's registration, called from the plugin's
`install()`:

<!-- include: plugins/wiggle/src/MultiWiggleAddTrackWorkflow/index.ts -->

```ts
import { lazy } from 'react'

import { AddTrackWorkflowType } from '@jbrowse/core/pluggableElementTypes'

import { MULTI_ROW_WORKFLOW } from './workflowName.ts'

import type PluginManager from '@jbrowse/core/PluginManager'

export default function MultiWiggleAddTrackWorkflowF(pm: PluginManager) {
  pm.addAddTrackWorkflowType(
    () =>
      new AddTrackWorkflowType({
        name: MULTI_ROW_WORKFLOW,
        displayName: 'Add multi-row track',
        ReactComponent: lazy(() => import('./AddTrackWorkflow.tsx')),
      }),
  )
}
```

- **`displayName`** is the entry in the dropdown.
- **`ReactComponent`** is the form. `lazy` loads its code when a user picks the
  workflow.
- **`category`** is `'specialized'` by default, which lists the workflow under
  "Specialized track types". Set `'general'` for one that takes any track.

## Write the form

The form receives two props:

- **`model`** is the add-track widget's model. Type it as
  `AddTrackWorkflowModel` from `@jbrowse/core/util`.
- **`switchWorkflow(name)`** moves the user to another workflow, as the file
  form does for a list of files.

Two helpers, also from `@jbrowse/core/util`:

- **`workflowForm(model, name, initial)`** returns `{ form, update }` and keeps
  the form's fields on the model. The drawer unmounts the form when it shows
  another widget, so fields kept in `useState` are lost.
- **`addTrackFromWidget({ model, session, conf })`** adds the track, shows it in
  the view the panel was opened from, and closes the panel.
  `addTracksFromWidget` takes a list as `confs`.

## See also

- [](/docs/developer_guides/creating_connection)
- [](/docs/developer_guides/extension_points)
- [](/docs/developer_guides/pluggable_elements)
