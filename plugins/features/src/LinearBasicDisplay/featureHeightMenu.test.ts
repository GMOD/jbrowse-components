import { resolveSubMenu } from '@jbrowse/core/ui/menuItems'
import { findMenuItem } from '@jbrowse/display-test-utils'

import { createTestEnvironment } from './testEnv.ts'

import type { MenuItem } from '@jbrowse/core/ui'

function subMenuOf(items: MenuItem[], label: string) {
  const item = findMenuItem(items, label)
  if (item && 'subMenu' in item) {
    return resolveSubMenu(item)
  } else {
    throw new Error(`submenu "${label}" not found`)
  }
}

function featureHeightSubMenu(display: { trackMenuItems: () => MenuItem[] }) {
  return subMenuOf(display.trackMenuItems(), 'Feature height')
}

function radio(subMenu: MenuItem[], label: string) {
  const item = findMenuItem(subMenu, label)
  if (item?.type === 'radio') {
    return item
  } else {
    throw new Error(`radio "${label}" not found`)
  }
}

describe('Feature height submenu', () => {
  it('holds the size presets, then a When features overflow subheader, then the modes', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    const subMenu = featureHeightSubMenu(display)

    const labels = subMenu.flatMap(i =>
      'label' in i && i.type !== 'subHeader' ? [i.label] : [],
    )
    expect(labels).toEqual([
      'Normal',
      'Compact',
      'Super-compact',
      'Collapsed',
      'Scroll',
      'Grow the track',
      'Fit to track height',
    ])
    expect(
      subMenu.filter(
        i => i.type === 'subHeader' && i.label === 'When features overflow',
      ),
    ).toHaveLength(1)
  })

  it('checks the resolved size preset', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    expect(radio(featureHeightSubMenu(display), 'Normal').checked).toBe(true)

    display.setCompactness('compact')
    const subMenu = featureHeightSubMenu(display)
    expect(radio(subMenu, 'Normal').checked).toBe(false)
    expect(radio(subMenu, 'Compact').checked).toBe(true)
  })

  it('collapses at the picked compactness, the checkbox beside the radios', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    display.setCompactness('superCompact')
    const collapsedItem = () =>
      featureHeightSubMenu(display).find(
        i => i.type === 'checkbox' && i.label === 'Collapsed',
      )
    expect(collapsedItem()).toMatchObject({ checked: false })

    display.setCollapsed(true)
    expect(collapsedItem()).toMatchObject({ checked: true })
    expect(display.layoutInputs).toMatchObject({
      compactness: 'superCompact',
      collapsed: true,
    })
    expect(radio(featureHeightSubMenu(display), 'Super-compact').checked).toBe(
      true,
    )
  })

  it('collapsed suppresses names + descriptions without clobbering the settings', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    display.setShowNames(true)
    display.setShowDescriptions(true)
    expect(display.showLabels).toBe(true)
    expect(display.effectiveShowDescriptions).toBe(true)

    display.setCollapsed(true)
    expect(display.showLabels).toBe(false)
    expect(display.effectiveShowDescriptions).toBe(false)
    expect(display.showNames).toBe(true)
    expect(display.showDescriptions).toBe(true)
    display.setCollapsed(false)
    expect(display.showLabels).toBe(true)
    expect(display.effectiveShowDescriptions).toBe(true)
  })

  it('the overflow radios track heightMode, orthogonal to the size presets', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    display.setCompactness('compact')
    const sizing = featureHeightSubMenu(display)

    expect(sizing.filter(i => i.type === 'checkbox').map(i => i.label)).toEqual(
      ['Collapsed'],
    )
    expect(radio(sizing, 'Fit to track height').checked).toBe(true)

    display.setHeightMode('grow')
    const sizing2 = featureHeightSubMenu(display)
    expect(radio(sizing2, 'Grow the track').checked).toBe(true)
    expect(radio(sizing2, 'Fit to track height').checked).toBe(false)
    expect(display.compactness).toBe('compact')
    expect(radio(sizing2, 'Compact').checked).toBe(true)
  })
})
