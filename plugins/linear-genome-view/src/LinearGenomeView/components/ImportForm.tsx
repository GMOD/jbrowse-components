import { useState } from 'react'

import BaseResult from '@jbrowse/core/TextSearch/BaseResults'
import {
  AssemblySelector,
  ControlRow,
  ErrorBanner,
  RefNameAutocomplete,
  RefNameAutocompleteEndAdornment,
  adornmentReservePx,
  useAssemblySelection,
  useRecentLocations,
} from '@jbrowse/core/ui'
import { getSession } from '@jbrowse/core/util'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import { retryFailedAssemblies } from '@jbrowse/core/util/viewStatus'
import CloseIcon from '@mui/icons-material/Close'
import { Button, CircularProgress, Container } from '@mui/material'
import { observer } from 'mobx-react'

import {
  fetchResults,
  navigateToSelectedOption,
  notifySearchFailure,
} from '../../searchUtils.ts'
import ShowWholeGenomeButton from './ShowWholeGenomeButton.tsx'
import { recentLocationOf, recentLocationsMenu } from './recentLocationsMenu.ts'

import type { LinearGenomeViewModel } from '../index.ts'

const useStyles = makeStyles()(theme => ({
  importFormContainer: {
    padding: theme.spacing(4),
  },
  row: {
    justifyContent: 'center',
    flexWrap: 'wrap',
  },
}))

const LinearGenomeViewImportForm = observer(
  function LinearGenomeViewImportForm({
    model,
  }: {
    model: LinearGenomeViewModel
  }) {
    const { classes } = useStyles()
    const session = getSession(model)
    const { error: viewError } = model
    const {
      selectedAssemblyName: selectedAsm,
      setSelectedAssemblyName,
      assemblyError,
      regions,
    } = useAssemblySelection(session, 'lgv')
    const { recentLocations, addRecentLocation, clearRecentLocations } =
      useRecentLocations(selectedAsm)

    const [entered, setEntered] = useState<{
      assemblyName: string
      text: string
      option?: BaseResult
    }>()
    const current = entered?.assemblyName === selectedAsm ? entered : undefined

    const value = current?.text ?? regions?.[0]?.refName ?? ''
    const displayError = assemblyError ?? viewError
    const retry = retryFailedAssemblies(
      session.assemblyManager,
      [selectedAsm, model.launchAssemblyName, ...model.assemblyNames].filter(
        name => name !== undefined,
      ),
    )

    async function navigate({
      option,
      record,
    }: {
      option: BaseResult
      record: boolean
    }) {
      model.setError(undefined)
      if (selectedAsm) {
        try {
          const moved = await navigateToSelectedOption({
            option,
            model,
            assemblyName: selectedAsm,
          })
          if (record && moved) {
            addRecentLocation(recentLocationOf(option))
          }
        } catch (e) {
          notifySearchFailure(session, e)
        }
      }
    }

    const recentMenuItems = recentLocationsMenu({
      recentLocations,
      onNavigate: option => {
        void navigate({ option, record: true })
      },
      onClear: clearRecentLocations,
    })

    return (
      <Container
        className={classes.importFormContainer}
        data-testid="import-form"
      >
        {displayError ? (
          <ErrorBanner error={displayError} onReset={retry} />
        ) : null}
        <form
          onSubmit={async event => {
            event.preventDefault()
            if (value) {
              await navigate({
                option: current?.option ?? new BaseResult({ label: value }),
                record: current !== undefined,
              })
            }
          }}
        >
          <ControlRow className={classes.row}>
            <AssemblySelector
              onChange={val => {
                model.setError(undefined)
                setSelectedAssemblyName(val)
              }}
              session={session}
              selected={selectedAsm}
            />
            {selectedAsm ? (
              assemblyError ? (
                <CloseIcon color="error" />
              ) : regions ? (
                <RefNameAutocomplete
                  fetchResults={(queryString, signal) =>
                    fetchResults({
                      session,
                      queryString,
                      assemblyName: selectedAsm,
                      signal,
                    })
                  }
                  session={session}
                  assemblyName={selectedAsm}
                  value={value}
                  minWidth={270}
                  adornmentWidth={adornmentReservePx({
                    menuItemCount: recentMenuItems.length,
                  })}
                  onChange={v => {
                    setEntered({ assemblyName: selectedAsm, text: v })
                  }}
                  onSelect={opt => {
                    setEntered({
                      assemblyName: selectedAsm,
                      text: opt.getDisplayString(),
                      option: opt,
                    })
                  }}
                  endAdornment={
                    <RefNameAutocompleteEndAdornment
                      menuItems={recentMenuItems}
                    />
                  }
                  helperText="Enter sequence name, feature name, or location"
                />
              ) : (
                <CircularProgress size={20} disableShrink />
              )
            ) : null}
            <Button
              data-testid="import-form-open"
              type="submit"
              disabled={!value}
              variant="contained"
              color="primary"
            >
              Open
            </Button>
            <ShowWholeGenomeButton
              model={model}
              assemblyName={selectedAsm}
              disabled={!!assemblyError || !regions}
            />
          </ControlRow>
        </form>
      </Container>
    )
  },
)

export default LinearGenomeViewImportForm
