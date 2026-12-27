import {
  ConfigurationSchema,
  FormatAboutConfigSchemaFactory,
} from '@jbrowse/core/configuration'
import { createJBrowseTheme } from '@jbrowse/core/ui'
import { types } from '@jbrowse/mobx-state-tree'
import { ThemeProvider } from '@mui/material'
import { cleanup, fireEvent, render, within } from '@testing-library/react'

import AboutDialogContents from './AboutDialogContents.tsx'
import { aboutTestPluginManager, makeTrackConf } from './testUtils.ts'

import type { TrackConfigModel } from '@jbrowse/core/pluggableElementTypes/models'
import type { AbstractSessionModel } from '@jbrowse/core/util'

const SessionModel = types
  .model('Session', {
    configuration: ConfigurationSchema('Root', {
      formatAbout: FormatAboutConfigSchemaFactory(),
    }),
  })
  .volatile(() => ({
    rpcManager: { call: async () => '@SQ\tSN:ctgA' },
  }))

function makeSession(hideUris = false) {
  return SessionModel.create(
    { configuration: { formatAbout: { uris: { show: !hideUris } } } },
    { pluginManager: aboutTestPluginManager },
  ) as unknown as AbstractSessionModel
}

function renderContents(config: TrackConfigModel, hideUris = false) {
  return render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <AboutDialogContents config={config} session={makeSession(hideUris)} />
    </ThemeProvider>,
  )
}

const config = makeTrackConf({
  trackId: 't1',
  name: 'Track 1',
  adapter: {
    type: 'TestAdapter',
    bamLocation: {
      localPath: '/srv/secretdir/x.bam',
      locationType: 'LocalPathLocation',
    },
  },
  metadata: { refNames: 'a metadata column that happens to share a name' },
})

test('shows the config, the file info panel and the copy button by default', async () => {
  const { findByText, getByText } = renderContents(config)
  expect(getByText('Copy config')).toBeTruthy()
  expect(await findByText(/SN:ctgA/)).toBeTruthy()
  expect(getByText('/srv/secretdir/x.bam')).toBeTruthy()
})

test('hideUris hides local paths, Copy config and the file header', () => {
  const { queryByText, getByText } = renderContents(config, true)
  expect(queryByText(/secretdir/)).toBeNull()
  expect(queryByText('Copy config')).toBeNull()
  // a file header carries `@SQ UR:` and `@PG CL:` paths of its own
  expect(queryByText('File info')).toBeNull()
  // exposes no locations, so it stays
  expect(getByText('Show ref names')).toBeTruthy()
})

test('Copy config writes a relative uri resolved against its baseUri', () => {
  const writeText = jest.fn<Promise<void>, [string]>(async () => {})
  Object.defineProperty(window, 'isSecureContext', {
    value: true,
    configurable: true,
  })
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText },
    configurable: true,
  })
  const { getByText } = renderContents(
    makeTrackConf({
      trackId: 'relative',
      name: 'Relative',
      adapter: {
        type: 'TestAdapter',
        bamLocation: {
          uri: 'x.bam',
          baseUri: 'https://example.org/hub/config.json',
          locationType: 'UriLocation',
        },
      },
    }),
  )
  fireEvent.click(getByText('Copy config'))
  const { bamLocation } = JSON.parse(writeText.mock.calls[0]![0]).adapter
  expect(bamLocation.uri).toBe('https://example.org/hub/x.bam')
  expect(bamLocation).not.toHaveProperty('baseUri')
})

// regression: the metadata card reused the *config* card's omit list, so a
// metadata key named after one of those config fields vanished
test('renders a metadata field named after an omitted config field', () => {
  const { getByText } = renderContents(config)
  expect(getByText(/a metadata column/)).toBeTruthy()
})

test('shows inline trackDb prose in the Description card only', () => {
  const { getAllByText, getByText } = renderContents(
    makeTrackConf({
      trackId: 't2',
      name: 'Track 2',
      metadata: {
        ucsc: { track: 'alphaMissense', html: '<p>predictions for all</p>' },
      },
    }),
  )
  expect(getAllByText('predictions for all')).toHaveLength(1)
  expect(getByText('Description')).toBeTruthy()
  expect(getByText('alphaMissense')).toBeTruthy()
})

describe('Advanced card', () => {
  const advancedConfig = makeTrackConf({
    trackId: 't3',
    name: 'Track 3',
    textSearch: { searchLabel: 'genes.ix', attributes: ['Zeta'] },
    formatDetails: { feature: 'jexl:{x:feature.id}' },
    formatAbout: { config: 'jexl:{Shown: 1}' },
  })

  test('holds advanced and callback slots, collapsed, out of Configuration', async () => {
    const { findByTestId, getByTestId, queryByText } =
      renderContents(advancedConfig)
    const main = within(getByTestId('BaseCard-Configuration'))
    expect(main.getByText('genes.ix')).toBeTruthy()
    expect(main.queryByText('Zeta')).toBeNull()
    expect(queryByText('Zeta')).toBeNull()
    fireEvent.click(
      within(getByTestId('BaseCard-Advanced')).getByRole('button'),
    )
    const advanced = within(await findByTestId('BaseCard-Advanced'))
    expect(await advanced.findByText('Zeta')).toBeTruthy()
    expect(advanced.getByText('jexl:{x:feature.id}')).toBeTruthy()
    expect(advanced.queryByText(/Shown/)).toBeNull()
  })

  test('is absent when the config sets nothing advanced', () => {
    const { queryByTestId } = renderContents(config)
    expect(queryByTestId('BaseCard-Advanced')).toBeNull()
  })

  test('is absent when only formatAbout.config, which the dialog omits, qualifies', () => {
    const { queryByTestId } = renderContents(
      makeTrackConf({ trackId: 't4', formatAbout: { config: 'jexl:{}' } }),
    )
    expect(queryByTestId('BaseCard-Advanced')).toBeNull()
  })

  // hideUris strips the location and leaves `adapter: {}`, which draws nothing
  test('is absent when hideUris leaves it only emptied sub-objects', () => {
    const indexed = makeTrackConf({
      trackId: 't5',
      adapter: {
        type: 'TestAdapter',
        baiLocation: { uri: 'x.bai', locationType: 'UriLocation' },
      },
    })
    expect(
      renderContents(indexed).queryByTestId('BaseCard-Advanced'),
    ).toBeTruthy()
    cleanup()
    expect(
      renderContents(indexed, true).queryByTestId('BaseCard-Advanced'),
    ).toBeNull()
  })
})
