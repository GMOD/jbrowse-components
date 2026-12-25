import { FormControlLabel, Radio, RadioGroup } from '@mui/material'
import { observer } from 'mobx-react'

const modeDescriptions = {
  auto: (
    <div>Run in-app clustering (slower, particularly with many samples)</div>
  ),
  manual: <div>Download R script to run the clustering in R (faster)</div>,
}

// `ClusterDialog`'s auto (in-app JS hclust) vs manual (download R script) mode
// picker, with `children` rendered above the radios.
const ClusterModeSelector = observer(function ClusterModeSelector({
  value,
  onChange,
  children,
}: {
  value: string
  onChange: (mode: string) => void
  children?: React.ReactNode
}) {
  return (
    <div>
      {children}
      <RadioGroup
        value={value}
        onChange={(_event, next) => {
          onChange(next)
        }}
      >
        {Object.entries(modeDescriptions).map(([key, label]) => (
          <FormControlLabel
            key={key}
            value={key}
            control={<Radio />}
            label={label}
          />
        ))}
      </RadioGroup>
    </div>
  )
})

export default ClusterModeSelector
