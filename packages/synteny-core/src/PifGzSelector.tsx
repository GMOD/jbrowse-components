import { FileSelector } from '@jbrowse/core/ui'
import { observer } from 'mobx-react'

import SwapAssemblies from './SwapAssemblies.tsx'

import type { PifGzSelectorProps } from './SelectorTypes.ts'

const PifGzSelector = observer(function PifGzSelector({
  assembly1,
  assembly2,
  swap,
  setSwap,
  fileLocation,
  setFileLocation,
  indexFileLocation,
  setIndexFileLocation,
  radioOption,
  rootModel,
}: PifGzSelectorProps) {
  return (
    <div>
      <div style={{ margin: 20 }}>
        Open the {radioOption} file and its index (.pif.gz.tbi or .pif.gz.csi)
        created by `jbrowse make-pif`
      </div>
      <div style={{ maxWidth: 400, margin: '0 auto' }}>
        <FileSelector
          name={`${radioOption} location`}
          inline
          description=""
          rootModel={rootModel}
          location={fileLocation}
          setLocation={setFileLocation}
        />
        <FileSelector
          name={`${radioOption} index location (.tbi or .csi)`}
          inline
          description=""
          rootModel={rootModel}
          location={indexFileLocation}
          setLocation={setIndexFileLocation}
        />
        <SwapAssemblies
          swap={swap}
          radioOption={radioOption}
          assembly1={assembly1}
          assembly2={assembly2}
          setSwap={setSwap}
          text1="query assembly"
          text2="target assembly"
        />
      </div>
    </div>
  )
})

export default PifGzSelector
