import { AssemblySelector } from '@jbrowse/core/ui'
import { getSession, useAddTrackFields } from '@jbrowse/core/util'
import { Button } from '@mui/material'
import { observer } from 'mobx-react'

import type { AddTrackComponentModel } from '@jbrowse/core/util'

// The list goes on the track as well as the adapter: a synteny view only
// offers tracks that cover every assembly it displays (filterTracks), so a
// track left listing just the assembly the widget was opened on never appears
// in the view it was made for.
function contribute({ assemblyNames }: { assemblyNames: string[] }) {
  return { trackConfig: { assemblyNames, adapter: { assemblyNames } } }
}

// A two-genome file reads as [query, target]. A file whose sequence names
// carry PanSN prefixes reads by name, so it may list more assemblies, in any
// order; an assembly named other than its prefix is mapped with the
// assemblyNameToPanSN slot in the config editor.
const label = (idx: number) =>
  idx === 0
    ? 'Query assembly'
    : idx === 1
      ? 'Target assembly'
      : `Assembly ${idx + 1}`

const ComparativeAddTrackComponent = observer(
  function ComparativeAddTrackComponent({
    model,
  }: {
    model: AddTrackComponentModel
  }) {
    const session = getSession(model)
    const defaultAsm = session.assemblies[0]?.name ?? ''
    const { form, update } = useAddTrackFields(
      model,
      'ComparativeAddTrackComponent',
      {
        assemblyNames: [defaultAsm, session.assemblies[1]?.name ?? defaultAsm],
      },
      contribute,
    )
    const { assemblyNames } = form

    return (
      <>
        {assemblyNames.map((assemblyName, idx) => (
          // eslint-disable-next-line @eslint-react/no-array-index-key -- list position is the identity; assemblies can repeat while the user edits
          <div key={idx}>
            <AssemblySelector
              session={session}
              label={label(idx)}
              helperText=""
              selected={assemblyName}
              onChange={asm => {
                update({
                  assemblyNames: assemblyNames.map((a, i) =>
                    i === idx ? asm : a,
                  ),
                })
              }}
              fullWidth
            />
            {idx >= 2 ? (
              <Button
                size="small"
                onClick={() => {
                  update({
                    assemblyNames: assemblyNames.filter((_, i) => i !== idx),
                  })
                }}
              >
                Remove
              </Button>
            ) : null}
          </div>
        ))}
        <Button
          variant="outlined"
          style={{ marginTop: 10 }}
          onClick={() => {
            update({ assemblyNames: [...assemblyNames, defaultAsm] })
          }}
        >
          Add assembly
        </Button>
      </>
    )
  },
)

export default ComparativeAddTrackComponent
