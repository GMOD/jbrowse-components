import { types } from '@jbrowse/mobx-state-tree'

import { viewTitle } from './viewTitle.ts'

import type { AbstractSessionModel } from '@jbrowse/core/util'

describe('viewTitle', () => {
  const session = types
    .model({})
    .volatile(() => ({
      assemblyManager: { getDisplayName: (name: string) => `${name} display` },
    }))
    .create(
      {},
      {
        pluginManager: { getViewType: () => ({ displayName: 'SV inspector' }) },
      },
    ) as unknown as AbstractSessionModel
  const title = (view: Omit<Parameters<typeof viewTitle>[0], 'type'>) =>
    viewTitle({ type: 'SvInspectorView', ...view }, session)

  it('prefers an explicit displayName', () => {
    expect(
      title({
        displayName: 'my view',
        fileName: 'sv.vcf',
        assemblyNames: ['volvox'],
      }),
    ).toBe('my view')
  })

  it('names a view after the file it loaded', () => {
    expect(title({ fileName: 'sv.vcf' })).toBe('sv.vcf')
  })

  it('joins assembly display names', () => {
    expect(title({ assemblyNames: ['volvox', 'volvox2'] })).toBe(
      'volvox display, volvox2 display',
    )
  })

  it('falls back to the view type when assemblyNames is empty', () => {
    // an LGV with no displayedRegions has assemblyNames === [], not undefined
    expect(title({ assemblyNames: [] })).toBe('SV inspector')
  })

  it('falls back to the view type when assemblyNames is absent', () => {
    expect(title({})).toBe('SV inspector')
  })

  it('reads blank while the view is still resolving its assembly', () => {
    expect(title({ assemblyNames: [], initialized: false })).toBe('')
  })

  it('reads the view type behind an import form', () => {
    expect(
      title({ assemblyNames: [], initialized: false, showImportForm: true }),
    ).toBe('SV inspector')
  })

  it('reads the view type once its init has failed', () => {
    expect(
      title({ assemblyNames: [], initialized: false, error: new Error('x') }),
    ).toBe('SV inspector')
  })

  it('annotates a minimized view', () => {
    expect(title({ assemblyNames: ['volvox'], minimized: true })).toBe(
      'volvox display (minimized)',
    )
  })

  it('annotates a minimized view that has a displayName', () => {
    expect(title({ displayName: 'my view', minimized: true })).toBe(
      'my view (minimized)',
    )
  })

  it('treats an emptied displayName as unset', () => {
    expect(title({ displayName: '', assemblyNames: ['volvox'] })).toBe(
      'volvox display',
    )
  })
})
