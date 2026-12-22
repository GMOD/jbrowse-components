import { useSyncExternalStore } from 'react'

import {
  localStorageGetBoolean,
  localStorageSetItem,
  notifyLocalStorageKey,
  subscribeToLocalStorageKey,
} from '@jbrowse/core/util/localStorage'

import type { MenuItem } from '@jbrowse/core/ui'

function searchBoxPrefKeys(prefix: string, numViews: number) {
  const compact = numViews <= 3
  const regime = compact ? 'compact' : 'large'
  return {
    compact,
    showKey: `${prefix}-showSearchBoxes-${regime}`,
    sideKey: `${prefix}-sideBySide-${regime}`,
  }
}

const unsaved = new Map<string, boolean>()

function readPref(key: string, defaultVal: boolean) {
  return unsaved.get(key) ?? localStorageGetBoolean(key, defaultVal)
}

function writePref(key: string, value: boolean) {
  if (localStorageSetItem(key, JSON.stringify(value))) {
    unsaved.delete(key)
  } else {
    unsaved.set(key, value)
  }
  notifyLocalStorageKey(key)
}

function usePref(key: string, defaultVal: boolean) {
  return useSyncExternalStore(
    notify => subscribeToLocalStorageKey(key, notify),
    () => readPref(key, defaultVal),
    () => defaultVal,
  )
}

function prefSetters(showKey: string, sideKey: string) {
  return {
    setShowSearchBoxes: (value: boolean) => {
      writePref(showKey, value)
    },
    setSideBySide: (value: boolean) => {
      writePref(sideKey, value)
    },
  }
}

export interface SearchBoxPrefs {
  showSearchBoxes: boolean
  setShowSearchBoxes: (value: boolean) => void
  sideBySide: boolean
  setSideBySide: (value: boolean) => void
}

export function useSearchBoxPrefs(prefix: string, numViews: number) {
  const { compact, showKey, sideKey } = searchBoxPrefKeys(prefix, numViews)
  return {
    showSearchBoxes: usePref(showKey, compact),
    sideBySide: usePref(sideKey, compact),
    ...prefSetters(showKey, sideKey),
  }
}

export function storedSearchBoxPrefs(prefix: string, numViews: number) {
  const { compact, showKey, sideKey } = searchBoxPrefKeys(prefix, numViews)
  return {
    showSearchBoxes: readPref(showKey, compact),
    sideBySide: readPref(sideKey, compact),
    ...prefSetters(showKey, sideKey),
  }
}

export function searchBoxMenuItems(
  {
    showSearchBoxes,
    setShowSearchBoxes,
    sideBySide,
    setSideBySide,
  }: SearchBoxPrefs,
  {
    keepMenuOpen,
    disabled,
  }: { keepMenuOpen?: boolean; disabled?: boolean } = {},
): MenuItem[] {
  return [
    {
      label: 'Show search boxes',
      type: 'checkbox',
      checked: showSearchBoxes,
      keepMenuOpen,
      disabled,
      disabledHelpText: 'Needs Show header',
      onClick: () => {
        setShowSearchBoxes(!showSearchBoxes)
      },
    },
    {
      label: 'Show search boxes stacked',
      type: 'checkbox',
      checked: !sideBySide,
      keepMenuOpen,
      disabled,
      disabledHelpText: 'Needs Show header',
      onClick: () => {
        setSideBySide(!sideBySide)
      },
    },
  ]
}
