import { useLocalStorage } from '@jbrowse/core/util/hooks'
import { Button, Typography } from '@mui/material'
import { observer } from 'mobx-react'

function useShowAdvanced() {
  return useLocalStorage('cluster-showAdvanced', false)
}

/**
 * The show/hide toggle and its contents, or nothing for a display with no
 * advanced controls.
 */
const ClusterAdvancedOptions = observer(function ClusterAdvancedOptions({
  children,
}: {
  children?: React.ReactNode
}) {
  const [showAdvanced, setShowAdvanced] = useShowAdvanced()
  return children ? (
    <div>
      <Button
        variant="contained"
        onClick={() => {
          setShowAdvanced(!showAdvanced)
        }}
      >
        {showAdvanced ? 'Hide advanced options' : 'Show advanced options'}
      </Button>
      {showAdvanced ? (
        <div>
          <Typography variant="h6">Advanced options</Typography>
          {children}
        </div>
      ) : null}
    </div>
  ) : null
})

export default ClusterAdvancedOptions
