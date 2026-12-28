import {
  RefNameAutocomplete,
  RefNameAutocompleteEndAdornment,
  adornmentReservePx,
  getInputWidth,
  useRecentLocations,
} from '@jbrowse/core/ui'
import { usePalette } from '@jbrowse/core/ui/PaletteContext'
import { alpha } from '@jbrowse/core/ui/palette'
import { getSession } from '@jbrowse/core/util'
import { observer } from 'mobx-react'

import {
  fetchResults,
  navigateToSelectedOption,
  notifySearchFailure,
} from '../../searchUtils.ts'
import { SPACING } from '../consts.ts'
import { recentLocationOf, recentLocationsMenu } from './recentLocationsMenu.ts'

import type { LinearGenomeViewModel } from '../model.ts'
import type BaseResult from '@jbrowse/core/TextSearch/BaseResults'
import type React from 'react'

const defaultStyle = { marginInline: SPACING }

const MIN_WIDTH = 175
const MAX_WIDTH = 550

export function searchBoxWidth(value: string) {
  return (
    getInputWidth(
      value,
      MIN_WIDTH,
      MAX_WIDTH,
      adornmentReservePx({ showHelp: true }),
    ) +
    2 * SPACING
  )
}

const SearchBox = observer(function SearchBox({
  model,
  showHelp = true,
  minWidth = MIN_WIDTH,
  maxWidth = MAX_WIDTH,
  style = defaultStyle,
}: {
  showHelp?: boolean
  model: LinearGenomeViewModel
  minWidth?: number
  maxWidth?: number
  style?: React.CSSProperties
}) {
  const palette = usePalette()
  const session = getSession(model)
  const { assemblyNames } = model
  const assemblyName = assemblyNames[0]!
  const { recentLocations, addRecentLocation, clearRecentLocations } =
    useRecentLocations(assemblyName)

  async function navigate(option: BaseResult) {
    try {
      if (await navigateToSelectedOption({ model, assemblyName, option })) {
        addRecentLocation(recentLocationOf(option))
      }
    } catch (e) {
      notifySearchFailure(session, e)
    }
  }

  const recentMenuItems = recentLocationsMenu({
    recentLocations,
    onNavigate: option => {
      void navigate(option)
    },
    onClear: clearRecentLocations,
  })

  return (
    <RefNameAutocomplete
      valueIsLocation
      onSelect={option => {
        void navigate(option)
      }}
      assemblyName={assemblyName}
      fetchResults={(queryString, signal) =>
        fetchResults({ session, queryString, assemblyName, signal })
      }
      session={session}
      value={model.coarseVisibleLocStrings}
      minWidth={minWidth}
      maxWidth={maxWidth}
      adornmentWidth={adornmentReservePx({
        showHelp,
        menuItemCount: recentMenuItems.length,
      })}
      style={style}
      endAdornment={
        <RefNameAutocompleteEndAdornment
          showHelp={showHelp}
          menuItems={recentMenuItems}
        />
      }
      inputStyle={{
        padding: 0,
        background: alpha(palette.background.paper, 0.8),
      }}
    />
  )
})

export default SearchBox
