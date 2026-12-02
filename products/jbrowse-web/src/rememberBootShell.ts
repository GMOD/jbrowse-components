import { localStorageSetJSON } from '@jbrowse/core/util/localStorage'

import type { Theme } from '@mui/material'

/**
 * Saves the colors this boot's theme draws the shell's boxes in, under the
 * config and theme selection index.html's theme check read, so the next boot
 * with the same pair paints them. Once per boot: a theme switched later is
 * saved by the boot that starts with it.
 */
export function rememberBootShell({ palette }: Theme) {
  const root = document.documentElement
  const key = root.dataset.bootShell
  if (key) {
    delete root.dataset.bootShell
    localStorageSetJSON('bootShell', {
      key,
      dark: palette.mode === 'dark',
      colors: {
        page: palette.background.default,
        bar: palette.primary.main,
        'bar-text': palette.primary.contrastText,
        view: palette.secondary.dark,
        'view-text': palette.secondary.contrastText,
        paper: palette.background.paper,
        'paper-text': palette.text.primary,
      },
    })
  }
}
