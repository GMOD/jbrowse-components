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

// Two assemblies read as [query, target]. Three or more read a PanSN-named
// file by each sample# prefix, in any order; an assembly named other than its
// prefix is mapped with the assemblyNameToPanSN slot in the config editor,
// which is also what reads a two-genome file by name.
const label = (idx: number, count: number) =>
  count > 2
    ? `Assembly ${idx + 1}`
    : idx === 0
      ? 'Query assembly'
      : 'Target assembly'

const helperText = (idx: number, count: number) =>
  idx > 0
    ? ''
    : count > 2
      ? 'Matched to the file by sample# prefix, in any order'
      : 'Add an assembly for a file aligning more genomes by sample# prefix'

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
              label={label(idx, assemblyNames.length)}
              helperText={helperText(idx, assemblyNames.length)}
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
