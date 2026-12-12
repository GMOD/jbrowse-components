import { observer } from 'mobx-react'

import type { MultiWaySyntenyDisplayModel } from '../model.ts'
import type { ReactNode } from 'react'

const StackScroll = observer(function StackScroll({
  model,
  children,
}: {
  model: Pick<MultiWaySyntenyDisplayModel, 'scrollTop'>
  children: ReactNode
}) {
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        transform: `translateY(${-model.scrollTop}px)`,
      }}
    >
      {children}
    </div>
  )
})

export default StackScroll
