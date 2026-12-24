import { subcommandForViewType } from './modes.ts'
import {
  parseSpec,
  specMode,
  viewSettingsFromSpec,
  withViewSettings,
} from './spec.ts'

import type { ViewSpec } from './spec.ts'

const spec: ViewSpec = {
  type: 'LinearSyntenyView',
  views: [{ assembly: 'a' }, { assembly: 'b' }],
  encoding: { opacity: 0.9 },
  mark: { interpolate: 'bump' },
}

describe('viewSettingsFromSpec', () => {
  it('drops the type discriminator and keeps the rest', () => {
    expect(viewSettingsFromSpec(spec)).toEqual({
      views: [{ assembly: 'a' }, { assembly: 'b' }],
      encoding: { opacity: 0.9 },
      mark: { interpolate: 'bump' },
    })
  })
})

describe('withViewSettings', () => {
  it('writes --view over the spec, member by member', () => {
    const settings = viewSettingsFromSpec({
      ...spec,
      mark: { type: 'link', interpolate: 'bump' },
    })
    expect(
      withViewSettings(settings, { mark: { interpolate: 'linear' } }),
    ).toMatchObject({
      encoding: { opacity: 0.9 },
      mark: { type: 'link', interpolate: 'linear' },
    })
    expect(settings.mark).toEqual({ type: 'link', interpolate: 'bump' })
  })

  it('leaves the settings alone with no --view', () => {
    expect(withViewSettings({ a: 1 })).toEqual({ a: 1 })
  })
})

describe('the view type a --spec names', () => {
  it('picks the linear view for a LinearGenomeView spec', () => {
    expect(specMode({ type: 'LinearGenomeView' })).toBe('linear')
    expect(subcommandForViewType('LinearGenomeView')).toBe('lgv')
  })

  it('has no subcommand to name for a view type jb2export cannot draw', () => {
    expect(subcommandForViewType('SpreadsheetView')).toBeUndefined()
  })
})

describe('parseSpec', () => {
  it('parses inline JSON too long to be a path', () => {
    const inline = JSON.stringify({
      type: 'DotplotView',
      views: [],
      note: 'x'.repeat(5000),
    })
    expect(parseSpec(inline).view.type).toBe('DotplotView')
  })

  // JSON.parse reported a mistyped path as `Unexpected token 's'`, which reads
  // as a malformed spec rather than as the file that isn't there
  it('names a path that is not on disk as a missing file', () => {
    expect(() => parseSpec('synteny.jsno')).toThrow(/no such file/)
  })

  it('still reports a syntax error in JSON that was written inline', () => {
    expect(() => parseSpec('{"type":')).toThrow(SyntaxError)
  })

  const view = { type: 'LinearGenomeView', assembly: 'volvox' }

  it('hands on the tracks and assemblies a session spec brings', () => {
    const sessionTracks = [{ trackId: 'a', uri: 'a.bw' }]
    expect(parseSpec(JSON.stringify({ views: [view], sessionTracks }))).toEqual(
      { view, sessionTracks },
    )
  })

  it('refuses a second view', () => {
    expect(() => parseSpec(JSON.stringify({ views: [view, view] }))).toThrow(
      '--spec has 2 views and jb2export draws one; jb2capture --spec takes a whole session',
    )
  })

  it('takes a layout and a session name, which one view draws the same without', () => {
    expect(
      parseSpec(
        JSON.stringify({
          views: [view],
          layout: { views: [0] },
          sessionName: 'demo',
        }),
      ),
    ).toEqual({ view })
  })

  it.each(['sessionConnections', 'tracks'])(
    'refuses the top-level key %s',
    key => {
      expect(() =>
        parseSpec(JSON.stringify({ views: [view], [key]: [] })),
      ).toThrow(
        `--spec has "${key}" beside its views, which jb2export does not read; it takes views, sessionAssemblies, sessionTracks, and jb2capture --spec takes a whole session`,
      )
    },
  )
})
