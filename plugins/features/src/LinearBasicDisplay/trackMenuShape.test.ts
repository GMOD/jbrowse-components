import { resolveSubMenu, staysOpenOnClick } from '@jbrowse/core/ui'
import { activeCount, clearAll } from '@jbrowse/core/ui/filterMenuItems'

import { createTestEnvironment } from './testEnv.ts'

import type { MenuItem } from '@jbrowse/core/ui'

function labelOf(item: MenuItem) {
  return 'label' in item ? item.label : undefined
}

function find(items: MenuItem[], label: string) {
  const item = items.find(i => labelOf(i) === label)
  if (item) {
    return item
  } else {
    throw new Error(
      `"${label}" not found in [${items.map(labelOf).join(', ')}]`,
    )
  }
}

function subMenuOf(items: MenuItem[], label: string) {
  const item = find(items, label)
  if ('subMenu' in item) {
    return resolveSubMenu(item)
  } else {
    throw new Error(`"${label}" has no submenu`)
  }
}

function click(item: MenuItem) {
  if ('onClick' in item) {
    item.onClick()
  } else {
    throw new Error(`"${labelOf(item)}" is not clickable`)
  }
}

describe('feature track menu shape', () => {
  it('keeps the menu open for every radio and checkbox that only writes a setting', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    const items: MenuItem[] = display.trackMenuItems()

    for (const group of [
      subMenuOf(items, 'Gene glyph'),
      subMenuOf(items, 'Subfeature labels'),
      subMenuOf(items, 'Show'),
      subMenuOf(items, 'Feature height'),
    ]) {
      for (const item of group) {
        if (item.type === 'radio' || item.type === 'checkbox') {
          expect([labelOf(item), staysOpenOnClick(item)]).toEqual([
            labelOf(item),
            true,
          ])
        }
      }
    }
  })

  it('keeps the menu open for the color radio that writes a setting, not the dialog openers', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    const colorBy = subMenuOf(display.trackMenuItems(), 'Color by')

    expect(
      colorBy.map(i => [
        labelOf(i),
        'onClick' in i ? staysOpenOnClick(i) : undefined,
      ]),
    ).toEqual([
      ['Default', true],
      ['Strand', true],
      ['Attribute...', false],
      ['Solid color...', false],
    ])
  })

  it('sinks the recovery items below the settings a subclass appends', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    display.setFeatureHighlights([{ refName: 'ctgA', name: 'gene1' }])

    const items: MenuItem[] = display.trackMenuItems()
    const rendered = items
      .toSorted((a, b) => (b.priority ?? 0) - (a.priority ?? 0))
      .map(labelOf)

    expect(rendered).toEqual([
      'Color by',
      'Group by',
      'Show',
      'Feature height',
      'Subfeature labels',
      'Gene glyph',
      'Clear 1 highlight',
      'Filter by',
      'Advanced',
    ])
  })

  it('offers a way to unpin once something is pinned, and not before', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()

    const labels = () => display.trackMenuItems().map(labelOf)
    expect(labels().some((l: unknown) => `${l}`.startsWith('Unpin'))).toBe(
      false,
    )

    display.togglePinnedFeature('gene1')
    display.togglePinnedFeature('gene2')
    expect(labels()).toContain('Unpin 2 features')

    const items: MenuItem[] = display.trackMenuItems()
    expect(find(items, 'Unpin 2 features').priority).toBe(
      find(items, 'Filter by').priority,
    )

    const unpin = find(items, 'Unpin 2 features')
    if ('onClick' in unpin) {
      unpin.onClick()
    }
    expect(display.pinnedFeatureCount).toBe(0)
    expect(labels().some((l: unknown) => `${l}`.startsWith('Unpin'))).toBe(
      false,
    )
  })

  it('lists the recovery rows under Filter by beside the gene category', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()

    const items: MenuItem[] = display.trackMenuItems()
    expect(labelOf(find(items, 'Filter by'))).toBe('Filter by')

    display.hideFeature('gene1')
    const filtering = subMenuOf(display.trackMenuItems(), 'Filter by (1)')
    expect(filtering.map(labelOf)).toEqual([
      'Edit filters...',
      'Genes',
      'Show 1 hidden feature',
      'Clear all filters',
    ])
  })

  it('does not offer to clear filters for a show-only list that is still being collected', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()

    display.toggleSoloFeature('gene1')
    display.toggleSoloFeature('gene2')
    expect(activeCount(display.featureNarrowings())).toBe(0)
    const collecting: MenuItem[] = display.trackMenuItems()
    expect(collecting.some(i => labelOf(i) === 'Filter by (1)')).toBe(false)

    display.applySolo()
    expect(activeCount(display.featureNarrowings())).toBe(1)
    expect(
      subMenuOf(display.trackMenuItems(), 'Filter by (1)').map(labelOf),
    ).toContain('Clear all filters')

    clearAll(display.featureNarrowings())
    expect(activeCount(display.featureNarrowings())).toBe(0)
  })

  it('counts each independent filter, including a subclass own', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()

    display.hideFeature('gene1')
    expect(activeCount(display.featureNarrowings())).toBe(1)
    display.setGenesFilter('only')
    expect(activeCount(display.featureNarrowings())).toBe(2)
    expect(
      display
        .trackMenuItems()
        .some((i: MenuItem) => labelOf(i) === 'Filter by (2)'),
    ).toBe(true)
  })

  it('offers the gene category under Filter by, all, only or hidden', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    const filter = subMenuOf(display.trackMenuItems(), 'Filter by')
    expect(filter.map(labelOf)).toEqual(['Edit filters...', 'Genes'])
    const genes = subMenuOf(filter, 'Genes')
    expect(genes.map(labelOf)).toEqual([
      'All features',
      'Only genes',
      'Hide genes',
    ])

    click(find(genes, 'Hide genes'))
    expect(display.genesFilter).toBe('exclude')
    const after = subMenuOf(display.trackMenuItems(), 'Filter by (1)')
    click(find(subMenuOf(after, 'Genes'), 'All features'))
    expect(display.genesFilter).toBeUndefined()
  })

  it('offers the labels as checkboxes, with the subfeature label radios in their own submenu', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    const show = subMenuOf(display.trackMenuItems(), 'Show')

    expect(show.map(labelOf)).toEqual([
      'Show names',
      'Show descriptions',
      'Show arrows',
      'Show chevrons',
      'Show gene bars',
    ])
    expect(
      subMenuOf(display.trackMenuItems(), 'Subfeature labels').map(labelOf),
    ).toEqual(['Auto', 'Off', 'Below', 'Overlay'])
  })

  it('says so when a ticked label is suppressed by collapsing', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    find(subMenuOf(display.trackMenuItems(), 'Show'), 'Show names')

    display.setCollapsed(true)
    const inert = find(
      subMenuOf(display.trackMenuItems(), 'Show'),
      'Show names — hidden while collapsed',
    )
    expect(inert.type === 'checkbox' && inert.checked).toBe(true)
    find(
      subMenuOf(display.trackMenuItems(), 'Show'),
      'Show descriptions — hidden while collapsed',
    )
  })

  it('says so when the gene bars have no names to sit behind', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    display.setShowGeneBars(true)
    find(subMenuOf(display.trackMenuItems(), 'Show'), 'Show gene bars')

    display.setShowNames(false)
    const inert = find(
      subMenuOf(display.trackMenuItems(), 'Show'),
      'Show gene bars — hidden with the names',
    )
    expect(inert.type === 'checkbox' && inert.checked).toBe(true)
  })

  it('says so for the subfeature label rung too', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    display.setSubfeatureLabels('below')
    find(subMenuOf(display.trackMenuItems(), 'Subfeature labels'), 'Below')

    display.setCollapsed(true)
    const inert = find(
      subMenuOf(display.trackMenuItems(), 'Subfeature labels'),
      'Below — hidden while collapsed',
    )
    expect(inert.type === 'radio' && inert.checked).toBe(true)
    find(subMenuOf(display.trackMenuItems(), 'Subfeature labels'), 'Off')
  })
})

describe('color swatches under a per-feature jexl slot', () => {
  const jexlColor = "jexl:get(feature,'type')=='CDS'?'red':'blue'"

  it('shows the default swatch instead of throwing', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    const plainFeature = display.featureColor
    const plainUtr = display.utrColor
    expect(typeof plainFeature).toBe('string')
    expect(typeof plainUtr).toBe('string')

    display.setColorValue(jexlColor)
    display.setUtrColor(jexlColor)
    expect(display.featureColor).toBe(plainFeature)
    expect(display.utrColor).toBe(plainUtr)
  })

  it('reads the track expression as Default, since no field paints', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    display.setColorValue(jexlColor)
    expect(display.colorByMode).toBe('default')
  })

  it('keeps a concrete color as the swatch', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    display.setColorValue('#ff0000')
    display.setUtrColor('#00ff00')
    expect(display.featureColor).toBe('#ff0000')
    expect(display.utrColor).toBe('#00ff00')
  })

  // an unset UTR color takes the feature's fill, so the swatch shows that
  it('shows the feature color where the UTR color is unset', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    display.setColorValue('#ff0000')
    expect(display.utrColor).toBe('#ff0000')
  })
})

describe('Color by > Strand', () => {
  it('colors by the strand field, which reads back as strand', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    const strand = find(
      subMenuOf(display.trackMenuItems(), 'Color by'),
      'Strand',
    ) as { onClick: () => void }
    strand.onClick()
    expect(display.colorByMode).toBe('strand')
    expect(display.categoricalColorField?.field).toBe('strand')
  })
})

describe('Color by > Solid color...', () => {
  const ticked = (display: { trackMenuItems: () => MenuItem[] }) =>
    subMenuOf(display.trackMenuItems(), 'Color by')
      .filter(item => 'checked' in item && item.checked)
      .map(item => ('label' in item ? item.label : ''))

  it('is the one ticked row while a constant color paints', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    expect(ticked(display)).toEqual(['Default'])
    display.setColorValue('#ff0000')
    expect(ticked(display)).toEqual(['Solid color...'])
    display.colorByField('strand')
    expect(ticked(display)).toEqual(['Strand'])
  })

  it('paints the constant kept beside a field again', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    display.setColorValue('#ff0000')
    display.colorByField('strand')
    display.pickSolidColor()
    expect(display.colorByMode).toBe('solid')
    expect(display.colorEncoding).toBe('#ff0000')
  })
})

describe('the Default color rung', () => {
  it('is what an unset color slot reads as', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    expect(display.colorByMode).toBe('default')
  })

  it('unsets the field the Strand item wrote', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    display.colorByField('strand')
    const item = find(
      subMenuOf(display.trackMenuItems(), 'Color by'),
      'Default',
    ) as { onClick: () => void }
    item.onClick()
    expect(display.colorByMode).toBe('default')
    expect(display.categoricalColorField).toBeUndefined()
  })

  it('drops a solid color, so Solid color... loses the tick to Default', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    display.setColorValue('#ff0000')
    expect(display.colorByMode).toBe('solid')
    ;(
      find(subMenuOf(display.trackMenuItems(), 'Color by'), 'Default') as {
        onClick: () => void
      }
    ).onClick()
    expect(display.colorByMode).toBe('default')
    expect(display.colorSetting.value).toBeUndefined()
  })

  it("returns to the track's own color after a field painted over it", () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    const own = "jexl:get(feature,'type')=='CDS'?'red':'blue'"
    display.setColorValue(own)
    const colorBy = () => subMenuOf(display.trackMenuItems(), 'Color by')
    ;(find(colorBy(), 'Strand') as { onClick: () => void }).onClick()
    expect(display.colorByMode).toBe('strand')
    display.colorByField('biotype')
    expect(display.colorByMode).toBe('attribute')
    ;(find(colorBy(), 'Default') as { onClick: () => void }).onClick()
    expect(display.colorByMode).toBe('default')
    expect(display.colorEncoding).toBe(own)
  })
})
