import { resolveSubMenu } from '@jbrowse/core/ui/menuItems'

import type { MenuDivider, MenuItem, MenuSubHeader } from '@jbrowse/core/ui'

/**
 * A built menu row, minus the two kinds that carry no state and are never what
 * a lookup by label means. Everything left derives from `BaseMenuItem`, so
 * `label`, `disabled` and `disabledHelpText` are all readable without narrowing.
 */
export type BuiltMenuItem = Exclude<MenuItem, MenuDivider | MenuSubHeader>

/**
 * Find a row by label, at any depth. `label` is a `ReactNode` on the union, so
 * this matches the string rows, which is what every caller means by a label.
 */
export function findMenuItem(
  items: MenuItem[],
  label: string,
): BuiltMenuItem | undefined {
  for (const item of items) {
    if (item.type !== 'divider' && item.type !== 'subHeader') {
      if (item.label === label) {
        return item
      }
      const found =
        'subMenu' in item
          ? findMenuItem(resolveSubMenu(item), label)
          : undefined
      if (found) {
        return found
      }
    }
  }
  return undefined
}

export function hasMenuItem(items: MenuItem[], label: string) {
  return findMenuItem(items, label) !== undefined
}

/** The rows nested under `label`, or [] where it isn't a submenu. */
export function menuSubItems(items: MenuItem[], label: string): MenuItem[] {
  const found = findMenuItem(items, label)
  return found && 'subMenu' in found ? resolveSubMenu(found) : []
}

/**
 * Click the row labelled `label`, failing loudly when there isn't one or it
 * isn't clickable: a `?.onClick?.()` that silently found nothing passes the
 * assertion after it for the wrong reason.
 */
export function clickMenuItem(items: MenuItem[], label: string) {
  const found = findMenuItem(items, label)
  if (!found || !('onClick' in found)) {
    throw new Error(`no clickable menu item labeled ${label}`)
  }
  found.onClick()
}
