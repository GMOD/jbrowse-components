import { useRef } from 'react'

import { makeStyles } from '@jbrowse/core/util/tss-react'
import { observer } from 'mobx-react'

import { stickyChromeTops } from '../stickyChrome.ts'
import RangeSelectOverlay from './RangeSelectOverlay.tsx'
import Scalebar from './Scalebar.tsx'
import { useRangeSelect } from './useRangeSelect.ts'

import type { LinearGenomeViewModel } from '../index.ts'

type LGV = LinearGenomeViewModel

const useStyles = makeStyles()({
  rubberbandControl: {
    cursor: 'crosshair',
    width: '100%',
    minHeight: 8,
    zIndex: 825,
  },
})

const Rubberband = observer(function Rubberband({ model }: { model: LGV }) {
  const ref = useRef<HTMLDivElement>(null)
  const { classes } = useStyles()
  const { stickyViewHeaders, headerHeight } = model
  const { scalebar } = stickyChromeTops({ stickyViewHeaders, headerHeight })
  const range = useRangeSelect(ref, model)

  return (
    <>
      <RangeSelectOverlay model={model} range={range} menuOffsetX={10} />
      <div
        data-testid="rubberband_controls"
        className={classes.rubberbandControl}
        style={scalebar ? { top: scalebar, position: 'sticky' } : undefined}
        ref={ref}
        onMouseDown={range.mouseDown}
        onMouseMove={range.mouseMove}
        // mouseleave, not mouseout, which bubbles from every child label
        onMouseLeave={range.mouseOut}
      >
        <Scalebar model={model} />
      </div>
    </>
  )
})

export default Rubberband
