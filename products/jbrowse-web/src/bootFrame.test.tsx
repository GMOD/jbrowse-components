import fs from 'node:fs'
import path from 'node:path'

import { act, render } from '@testing-library/react'
import { observable, runInAction } from 'mobx'

import {
  HEADER_BAR_HEIGHT,
  HEADER_OVERVIEW_HEIGHT,
  RESIZE_HANDLE_HEIGHT,
  SCALE_BAR_HEIGHT,
  TRACK_OUTLINE_BORDER,
  TRACK_TOP_GAP,
} from '../../../plugins/linear-genome-view/src/LinearGenomeView/consts.ts'
import { makeTicks } from '../../../plugins/linear-genome-view/src/LinearGenomeView/util.ts'
import BootFrameHold from './components/BootFrameHold.tsx'

const html = fs.readFileSync(
  path.join(__dirname, '../public/index.html'),
  'utf8',
)
const script = /<script id="boot-frame">([\s\S]*?)<\/script>/.exec(html)![1]!
const markup = /<div id="boot-shell">[\s\S]*?(?=\s*<!-- draws the linear)/.exec(
  html,
)![0]

const WIDTH = 1268
const box = () =>
  document.querySelector<HTMLElement>('.boot-shell-view > div:last-child')!
const shell = () => document.getElementById('boot-shell')
const texts = (selector: string) =>
  [...document.querySelectorAll(selector)].map(e => e.textContent)
const drawn = () => document.documentElement.classList.contains('boot-frame')

const track = (trackId: string, height?: number) => ({ trackId, height })
const lgv = (view: object) => ({
  views: [
    {
      type: 'LinearGenomeView',
      assembly: 'canFam4',
      loc: 'chr18:20722001-20725500',
      ...view,
    },
  ],
})

async function boot(session: object | string, config?: object) {
  window.location.hash =
    typeof session === 'string'
      ? session
      : `config=c.json&session=spec-${encodeURIComponent(JSON.stringify(session))}`
  window.__jbrowseEarlyConfig = config
    ? {
        configPath: 'c.json',
        config: Promise.resolve(config),
        url: Promise.resolve(undefined),
      }
    : undefined
  Object.defineProperty(box(), 'clientWidth', { value: WIDTH })
  // eslint-disable-next-line no-eval
  ;(0, eval)(script)
  await Promise.resolve()
  await Promise.resolve()
}

beforeEach(() => {
  document.body.innerHTML = markup
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: () => ({ matches: false }),
  })
})

afterEach(() => {
  document.documentElement.className = ''
  window.location.hash = ''
  window.__jbrowseEarlyConfig = undefined
  localStorage.clear()
  Reflect.deleteProperty(window, 'matchMedia')
  jest.useRealTimers()
})

test('a link draws its place, and its tracks where the linear view puts them', async () => {
  await boot({
    ...lgv({
      displayName: 'FGF4',
      tracks: [track('genes', 60), track('alleles', 50)],
    }),
    sessionTracks: [{ trackId: 'alleles', name: 'Known alleles' }],
  })
  expect(texts('.boot-shell-title')).toEqual(['FGF4'])
  expect(texts('.boot-frame-loc')).toEqual(['chr18:20,722,001..20,725,500'])
  const LABEL = 31
  const header = HEADER_OVERVIEW_HEIGHT + HEADER_BAR_HEIGHT + SCALE_BAR_HEIGHT
  const around = LABEL + RESIZE_HANDLE_HEIGHT + 2 * TRACK_OUTLINE_BORDER
  expect(
    [...document.querySelectorAll<HTMLElement>('.boot-frame-track')].map(e => [
      e.style.top,
      e.style.height,
    ]),
  ).toEqual([
    [`${header + TRACK_TOP_GAP}px`, `${60 + around}px`],
    [`${header + 2 * TRACK_TOP_GAP + 60 + around}px`, `${50 + around}px`],
  ])
})

test('the config names the tracks the link does not', async () => {
  const session = lgv({ tracks: [track('genes', 60)] })
  await boot(session)
  expect(texts('.boot-frame-label')).toEqual([])
  document.body.innerHTML = markup
  await boot(session, {
    tracks: [{ trackId: 'genes', name: 'RefSeq <b>genes</b>' }],
  })
  expect(texts('.boot-frame-label')).toEqual(['RefSeq <b>genes</b>'])
})

test('a track of unknown height ends the list', async () => {
  await boot(lgv({ tracks: [track('a', 60), 'b', track('c', 60)] }), {
    tracks: [{ trackId: 'b', name: 'B' }],
  })
  expect(document.querySelectorAll('.boot-frame-track')).toHaveLength(1)
})

test.each([
  [20722000, 20725500],
  [160525000, 160655000],
  [0, 248956422],
])('the ruler numbers %d-%d as the linear view does', async (start, end) => {
  await boot(lgv({ loc: `chr1:${start + 1}-${end}`, tracks: [track('a', 60)] }))
  const scale = (end - start) / WIDTH
  expect(texts('.boot-frame-ruler > span')).toEqual(
    makeTicks(start, end, scale)
      .filter(t => t.type === 'major' && (t.base - start) / scale > 60)
      .filter(t => t.base < end)
      .map(t => (t.base + 1).toLocaleString('en-US')),
  )
})

test.each([
  ['a gene name', lgv({ loc: 'FGF4', tracks: [track('a', 60)] })],
  ['no tracks', lgv({})],
  ['two views', { views: [lgv({}).views[0], lgv({}).views[0]] }],
  ['a saved session', 'config=c.json&session=share-abc'],
  ['a session that does not parse', 'config=c.json&session=spec-{oops'],
])('%s keeps the Loading box', async (_name, session) => {
  await boot(session)
  expect(drawn()).toBe(false)
  expect(box().textContent).toContain('Loading')
})

test('labels a reader moved off the row keep the Loading box', async () => {
  localStorage.setItem('lgv-trackLabels', 'overlapping')
  await boot(lgv({ tracks: [track('a', 60)] }))
  expect(drawn()).toBe(false)
})

describe('the hold', () => {
  const flush = () => act(async () => {})
  const launching = () => {
    const view = observable<{
      type: string
      initialized: boolean
      pendingLaunch: object | undefined
    }>({ type: 'LinearGenomeView', initialized: false, pendingLaunch: {} })
    return { view, session: { views: [view] } as never }
  }

  test('keeps the frame until the view has its tracks', async () => {
    await boot(lgv({ tracks: [track('a', 60)] }))
    const { view, session } = launching()
    render(<BootFrameHold session={session} />)
    await flush()
    expect(shell()).not.toBeNull()
    act(() => {
      runInAction(() => {
        view.initialized = true
        view.pendingLaunch = undefined
      })
    })
    await flush()
    expect(shell()).toBeNull()
  })

  test('lets a slow load show what it waits on', async () => {
    // the shell's release waits a microtask
    jest.useFakeTimers({ doNotFake: ['queueMicrotask'] })
    await boot(lgv({ tracks: [track('a', 60)] }))
    render(<BootFrameHold session={launching().session} />)
    act(() => {
      jest.advanceTimersByTime(3000)
    })
    await flush()
    expect(shell()).toBeNull()
  })
})
