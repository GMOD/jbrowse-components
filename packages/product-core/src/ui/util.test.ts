import {
  ConfigurationSchema,
  FormatAboutConfigSchemaFactory,
} from '@jbrowse/core/configuration'
import { types } from '@jbrowse/mobx-state-tree'

import { aboutTestPluginManager, makeTrackConf } from './testUtils.ts'
import { getAboutDialogConfig } from './util.ts'

import type { AbstractSessionModel } from '@jbrowse/core/util'

const SessionModel = types.model('Session', {
  configuration: ConfigurationSchema('Root', {
    formatAbout: FormatAboutConfigSchemaFactory(),
  }),
})

function makeSession(
  formatAboutConfig: Record<string, unknown> = {},
  hideUris = false,
) {
  return SessionModel.create(
    {
      configuration: {
        formatAbout: { config: formatAboutConfig, uris: { show: !hideUris } },
      },
    },
    { pluginManager: aboutTestPluginManager },
  ) as unknown as AbstractSessionModel
}

describe('getAboutDialogConfig', () => {
  it('shows the config as written', () => {
    const out = getAboutDialogConfig({
      config: makeTrackConf({ trackId: 't1', name: 'Track 1' }),
      session: makeSession(),
    })
    expect(out.config.name).toBe('Track 1')
  })

  it('applies a track-level formatAbout.config jexl with config context', () => {
    // regression: the track formatAbout.config callback must receive the
    // resolved config as context, matching the session-level behavior
    const config = makeTrackConf({
      trackId: 't1',
      name: 'Track 1',
      formatAbout: { config: "jexl:{'Computed': config.name}" },
    })
    const out = getAboutDialogConfig({ config, session: makeSession() })
    expect(out.config.Computed).toBe('Track 1')
  })

  it('lets session formatAbout.config override and track override that', () => {
    const config = makeTrackConf({
      trackId: 't1',
      name: 'Track 1',
      formatAbout: { config: { source: 'track' } },
    })
    const out = getAboutDialogConfig({
      config,
      session: makeSession({ source: 'session', sessionOnly: true }),
    })
    // track formatAbout wins over session formatAbout
    expect(out.config.source).toBe('track')
    expect(out.config.sessionOnly).toBe(true)
  })

  // `jexl:config.name` where `jexl:{Name:config.name}` was meant. Spread, the
  // string became dialog rows keyed 0, 1, 2; dropped, it did nothing
  it('refuses a callback that returns something other than an object', () => {
    const config = makeTrackConf({
      trackId: 't1',
      name: 'Track 1',
      formatAbout: { config: 'jexl:config.name' },
    })
    expect(() =>
      getAboutDialogConfig({ config, session: makeSession() }),
    ).toThrow('returned a string')
  })

  // the two formatAbout slots fold differently: `config` is a merge a track can
  // win key-by-key, `uris.show` shows only where both allow it
  it.each([
    [false, false, false],
    [false, true, true],
    [true, false, true],
    [true, true, true],
  ])('ORs hideUris (session %p, track %p)', (session, track, expected) => {
    const config = makeTrackConf({
      trackId: 't1',
      formatAbout: { uris: { show: !track } },
    })
    expect(
      getAboutDialogConfig({ config, session: makeSession({}, session) })
        .hideUris,
    ).toBe(expected)
  })

  describe('advanced split', () => {
    const written = {
      trackId: 't1',
      name: 'Track 1',
      textSearch: { searchLabel: 'genes.ix', attributes: ['Name'] },
      formatDetails: { feature: 'jexl:{x:feature.id}', maxDepth: 3 },
    }

    it('moves advanced and callback slots out of the main config', () => {
      const out = getAboutDialogConfig({
        config: makeTrackConf(written),
        session: makeSession(),
      })
      expect(out.config.name).toBe('Track 1')
      expect(out.config.textSearch).toEqual({ searchLabel: 'genes.ix' })
      expect(out.config.formatDetails).toBeUndefined()
      expect(out.advanced.textSearch).toEqual({
        attributes: ['Name'],
      })
      expect(out.advanced.formatDetails).toEqual({
        feature: 'jexl:{x:feature.id}',
        maxDepth: 3,
      })
    })

    it('gives a formatAbout callback the whole config', () => {
      const out = getAboutDialogConfig({
        config: makeTrackConf({
          ...written,
          formatAbout: {
            config: 'jexl:{Indexed: config.textSearch.attributes}',
          },
        }),
        session: makeSession(),
      })
      expect(out.config.Indexed).toEqual(['Name'])
    })

    it('lets a callback hide an advanced key from both sides', () => {
      const out = getAboutDialogConfig({
        config: makeTrackConf({
          ...written,
          formatAbout: { config: 'jexl:{textSearch: undefined}' },
        }),
        session: makeSession(),
      })
      expect(out.config.textSearch).toBeUndefined()
      expect(out.advanced.textSearch).toBeUndefined()
      expect(out.advanced.formatDetails).toBeDefined()
    })
  })
})
