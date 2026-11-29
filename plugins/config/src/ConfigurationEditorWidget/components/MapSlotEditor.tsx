import { FormHelperText, InputLabel } from '@mui/material'
import { observer } from 'mobx-react'

import MapEntryCard, { MapAddCard } from './MapEntryCard.tsx'

// shared shell for map slot editors (numberMap, stringArrayMap): a labelled
// list of per-key cards plus an "add key" card. Adding a key that is already
// there leaves its value alone.
const MapSlotEditor = observer(function MapSlotEditor<V>({
  name,
  description,
  entries,
  emptyValue,
  setMap,
  renderValue,
}: {
  name: string
  description: string
  entries: [string, V][]
  emptyValue: V
  setMap: (val: Record<string, V>) => void
  renderValue: (val: V, set: (val: V) => void, key: string) => React.ReactNode
}) {
  const obj = Object.fromEntries(entries)
  return (
    <>
      <InputLabel>{name}</InputLabel>
      {entries.map(([key, val]) => (
        <MapEntryCard
          key={key}
          title={key}
          onDelete={() => {
            const { [key]: _omit, ...rest } = obj
            setMap(rest)
          }}
        >
          {renderValue(
            val,
            newVal => {
              setMap({ ...obj, [key]: newVal })
            },
            key,
          )}
        </MapEntryCard>
      ))}
      <MapAddCard
        onAdd={key => {
          if (!Object.hasOwn(obj, key)) {
            setMap({ ...obj, [key]: emptyValue })
          }
        }}
      />
      <FormHelperText>{description}</FormHelperText>
    </>
  )
})

export default MapSlotEditor
