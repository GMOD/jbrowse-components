import { useState } from 'react'

import { observer } from 'mobx-react'

import LabeledCheckbox from './LabeledCheckbox.tsx'
import MonospaceTextField from './MonospaceTextField.tsx'

// The session a share or export dialog is about to hand over, as indented JSON
// behind a checkbox, so the sender can read what they are sending whichever
// link carries it. Used by jbrowse-desktop's ExportToWebDialog; jbrowse-web's
// ShareDialog opens its own SessionJsonDialog instead.
const SessionJsonPanel = observer(function SessionJsonPanel({
  session,
}: {
  session: unknown
}) {
  const [show, setShow] = useState(false)
  return (
    <>
      <LabeledCheckbox
        checked={show}
        onChange={val => {
          setShow(val)
        }}
        label="Show readable JSON"
      />
      {show ? (
        <MonospaceTextField
          label="Session JSON"
          value={JSON.stringify(session, null, 2)}
          readOnly
          fullWidth
          maxRows={20}
        />
      ) : null}
    </>
  )
})

export default SessionJsonPanel
