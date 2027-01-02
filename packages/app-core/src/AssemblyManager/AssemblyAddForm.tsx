import { useState } from 'react'

import { SubmitForm } from '@jbrowse/core/ui'
import AddGenomePane from '@jbrowse/core/ui/AddGenomePane'
import { getEnv } from '@jbrowse/core/util'
import {
  applyClassifiedFiles,
  buildAssemblyConf,
  genbankTracks,
  getAssemblyName,
  initialFormState,
  isFormReady,
} from '@jbrowse/core/util/assemblyConfigUtils'
import { observer } from 'mobx-react'

import type { AssemblyManagerSession } from './types.ts'
import type { FileLocation } from '@jbrowse/core/util/types'

const AssemblyAddForm = observer(function AssemblyAddForm({
  session,
  onClose,
  initialFiles,
}: {
  session: AssemblyManagerSession
  onClose: () => void
  initialFiles?: FileLocation[]
}) {
  const [form, setForm] = useState(() =>
    initialFiles
      ? applyClassifiedFiles(initialFormState(), initialFiles, new Set())
      : initialFormState(),
  )
  const ready = isFormReady(form)

  async function onSubmit() {
    try {
      const name = getAssemblyName(form)
      if (session.takenAssemblyNames.includes(name)) {
        throw new Error(
          `An assembly named "${name}" is already open. Give this one a different name.`,
        )
      }
      // web has no samtools faidx, so a plain FASTA stays unindexed
      const conf = await buildAssemblyConf(
        form,
        (fastaLocation: FileLocation) => ({
          type: 'UnindexedFastaAdapter' as const,
          fastaLocation,
        }),
      )
      session.addAssembly(conf)
      for (const track of genbankTracks([conf])) {
        session.publishTrackConf(track)
      }
      session.notify(`Added "${conf.name}"`, 'success')
      onClose()
    } catch (e) {
      console.error(e)
      session.notify(`${e}`, 'error')
    }
  }

  return (
    <SubmitForm
      submitDisabled={!ready}
      onCancel={onClose}
      onSubmit={() => {
        onSubmit().catch((e: unknown) => {
          console.error(e)
        })
      }}
    >
      <AddGenomePane
        form={form}
        setForm={setForm}
        initialFiles={initialFiles}
        rootModel={getEnv(session).pluginManager.rootModel}
      />
    </SubmitForm>
  )
})

export default AssemblyAddForm
