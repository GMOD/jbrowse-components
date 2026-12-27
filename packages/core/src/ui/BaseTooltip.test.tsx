import { Profiler } from 'react'

import { act, render } from '@testing-library/react'

import BaseTooltip from './BaseTooltip.tsx'
import { StyleThemeProvider } from './PaletteContext.tsx'
import SanitizedHTML from './SanitizedHTML.tsx'
import { resolveStyleTheme } from './styleTheme.ts'

import type { TooltipPlacement } from './BaseTooltip.tsx'

// The tooltip is the one piece of display chrome that is not behind either
// bring-your-own provider: a display renders it directly, so an embedder cannot
// swap it. That makes its own look load-bearing for
// `products/jbrowse-build-your-own`'s claim that stock displays render no
// Material UI, and it is exactly the shape that claim's smoke census cannot
// see -- an emotion class carries no `Mui*` in its name, so a tooltip styled
// from the MUI *default* theme (which is what a host with no ThemeProvider
// gets) counted as zero.
//
// So it is pinned here instead, deterministically, rather than left to a hover
// in a headless browser that may or may not land on a feature.
//
// What it *imports* is pinned separately, in `util/tss-react/muiFree.test.ts`:
// this file can only see what reaches the DOM, and the failure that motivated
// that guard reached none of it. `Portal` renders no element to carry a class
// and `fontFamily: inherit` defeats the Roboto fingerprint, so a Material
// component sat in this module for months with every check green.

function move(clientX: number, clientY: number) {
  act(() => {
    window.dispatchEvent(new PointerEvent('pointermove', { clientX, clientY }))
  })
}

// First in the file: the last pointer position is remembered module-wide.
test('stays hidden while there is no pointer to open at', () => {
  const { getByText } = render(<BaseTooltip>ctgA:1..100</BaseTooltip>)

  const tip = getByText('ctgA:1..100')
  expect(tip.style.visibility).toBe('hidden')
  move(300, 120)
  expect(tip.style.visibility).toBe('')
})

test('styles itself inline, with no emotion or Mui class to carry a theme', () => {
  const { getByText } = render(<BaseTooltip>ctgA:1..100</BaseTooltip>)

  const tip = getByText('ctgA:1..100')
  expect(tip.className).toBe('')
  expect(tip.style.backgroundColor).toBe('rgba(97, 97, 97, 0.9)')
  expect(tip.style.color).toBe('rgb(255, 255, 255)')
})

// Material UI's default typography is `Roboto, Helvetica, Arial, sans-serif`,
// and a tooltip that stated it landed a font the embedding page never loaded on
// top of their own. Inheriting puts it in whatever it is portaled into --
// Roboto in JBrowse's products, whose CssBaseline sets the body font.
test('inherits the host font rather than naming one', () => {
  const { getByText } = render(<BaseTooltip>ctgA:1..100</BaseTooltip>)

  expect(getByText('ctgA:1..100').style.fontFamily).toBe('inherit')
})

// Without it the box lands wherever the document flow put the portal.
test('is fixed to the viewport', () => {
  const { getByText } = render(
    <BaseTooltip clientPoint={{ x: 10, y: 20 }}>ctgA:1..100</BaseTooltip>,
  )

  expect(getByText('ctgA:1..100').style.position).toBe('fixed')
})

describe('placement', () => {
  let anchorRect = new DOMRect(500, 300, 40, 30)

  function transformAt(placement: TooltipPlacement, x: number, y: number) {
    const { getByRole, unmount } = render(
      <BaseTooltip placement={placement} clientPoint={{ x, y }}>
        tip
      </BaseTooltip>,
    )
    const { transform } = getByRole('tooltip').style
    unmount()
    return transform
  }

  // a 100x20 tooltip in a 1000x600 viewport
  beforeEach(() => {
    const { documentElement } = document
    jest.spyOn(documentElement, 'clientWidth', 'get').mockReturnValue(1000)
    jest.spyOn(documentElement, 'clientHeight', 'get').mockReturnValue(600)
    jest
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement) {
        return this.getAttribute('role') === 'tooltip'
          ? new DOMRect(0, 0, 100, 20)
          : anchorRect
      })
  })
  afterEach(() => {
    jest.restoreAllMocks()
  })

  test('-start and -end line up an edge with the point, and neither centers', () => {
    expect(transformAt('right', 500, 300)).toBe('translate(515px, 290px)')
    expect(transformAt('right-start', 500, 300)).toBe('translate(515px, 300px)')
    expect(transformAt('right-end', 500, 300)).toBe('translate(515px, 280px)')
    expect(transformAt('top', 500, 300)).toBe('translate(450px, 265px)')
    expect(transformAt('top-start', 500, 300)).toBe('translate(500px, 265px)')
    expect(transformAt('top-end', 500, 300)).toBe('translate(400px, 265px)')
  })

  test('flips at each viewport edge and keeps the gap', () => {
    expect(transformAt('right', 950, 300)).toBe('translate(835px, 290px)')
    expect(transformAt('left', 50, 300)).toBe('translate(65px, 290px)')
    expect(transformAt('bottom', 500, 580)).toBe('translate(450px, 545px)')
    expect(transformAt('top', 500, 20)).toBe('translate(450px, 35px)')
  })

  test('shifts to stay 8px inside the viewport', () => {
    expect(transformAt('right', 500, 2)).toBe('translate(515px, 8px)')
    expect(transformAt('right', 500, 598)).toBe('translate(515px, 572px)')
    expect(transformAt('bottom', 5, 300)).toBe('translate(8px, 315px)')
    expect(transformAt('bottom', 995, 300)).toBe('translate(892px, 315px)')
  })

  test('an anchored tooltip follows a scroll, in a shadow tree too', () => {
    const host = document.createElement('div')
    document.body.append(host)
    for (const root of [document.body, host.attachShadow({ mode: 'open' })]) {
      const scroller = document.createElement('div')
      const anchor = document.createElement('button')
      scroller.append(anchor)
      root.append(scroller)
      anchorRect = new DOMRect(500, 300, 40, 30)
      const { getByRole, unmount } = render(
        <BaseTooltip anchor={anchor}>tip</BaseTooltip>,
      )
      const tip = getByRole('tooltip')
      expect(tip.style.transform).toBe('translate(470px, 274px)')

      anchorRect = new DOMRect(500, 200, 40, 30)
      scroller.dispatchEvent(new Event('scroll'))
      expect(tip.style.transform).toBe('translate(470px, 174px)')
      unmount()
    }
  })

  // ADR-028
  test('following the pointer renders nothing, and a controlled point ignores it', () => {
    const onRender = jest.fn()
    move(400, 300)
    const { getByText } = render(
      <Profiler id="tooltip" onRender={onRender}>
        <BaseTooltip>following</BaseTooltip>
        <BaseTooltip clientPoint={{ x: 400, y: 300 }}>controlled</BaseTooltip>
      </Profiler>,
    )
    move(500, 300)
    expect(getByText('following').style.transform).toBe(
      'translate(515px, 290px)',
    )
    expect(getByText('controlled').style.transform).toBe(
      'translate(415px, 290px)',
    )
    expect(onRender).toHaveBeenCalledTimes(1)
  })
})

// The second anchoring: hung off an element rather than following the pointer,
// which is what a control's hover label wants. `@jbrowse/display-ui`'s
// `useTooltip` supplies the hover and the dismissal and drives this arm; the box
// is this component either way, so the two cannot drift apart in look, portal
// target or z-index.
test('anchors to an element, and names itself for aria-describedby', () => {
  const anchor = document.createElement('button')
  document.body.append(anchor)

  const { getByText } = render(
    <BaseTooltip id="tip-1" anchor={anchor}>
      Hide legend
    </BaseTooltip>,
  )

  const tip = getByText('Hide legend')
  expect(tip.id).toBe('tip-1')
  expect(tip.getAttribute('role')).toBe('tooltip')
  expect(tip.style.position).toBe('fixed')
})

// A tooltip mounts because the pointer landed on something, so by the time it
// exists the event that could position it has been delivered. The callers that
// hover an ELEMENT (an SVG arc, a breakpoint connector) have no point to pass
// and are the ones this is for.
test('a tooltip with no clientPoint opens at the pointer, not at nothing', () => {
  move(300, 120)

  const { getByText } = render(<BaseTooltip>ctgA:1..100</BaseTooltip>)

  const tip = getByText('ctgA:1..100')
  expect(tip.style.visibility).not.toBe('hidden')
  expect(tip.style.transform).not.toBe('')
})

// The tooltip has to leave its track's `contain: strict` box, so it portals.
// `document.body` is the default, which is what MUI's `Portal` gave it before
// the toolkit came out of this file.
test('portals to document.body when no container is configured', () => {
  const { getByText } = render(<BaseTooltip>ctgA:1..100</BaseTooltip>)

  expect(getByText('ctgA:1..100').closest('body')).toBe(document.body)
})

// A shadow-DOM embed states its container once, on the same config slot MUI's
// own portaled components read (`components.MuiPopper.defaultProps.container`),
// and `resolveStyleTheme` lifts it onto the style theme so reading it here
// costs no UI toolkit. It is a *function* because the root does not exist when
// the config is built, which is the arm that actually gets used.
test('portals into the container a shadow-DOM host configured', () => {
  const host = document.createElement('div')
  document.body.append(host)
  const theme = resolveStyleTheme({
    configTheme: {
      components: { MuiPopper: { defaultProps: { container: () => host } } },
    },
  })

  const { getByText } = render(
    <StyleThemeProvider theme={theme}>
      <BaseTooltip>ctgA:1..100</BaseTooltip>
    </StyleThemeProvider>,
  )

  expect(host.contains(getByText('ctgA:1..100'))).toBe(true)
})

// The container is a fact about where the app is mounted, not about how it
// looks, so a preset must not take it away — `resolveStyleTheme` merges presets
// over `configTheme` for sizing, and reading the container from that merge
// would drop it for any embed that also picks a named theme.
test('a named theme does not lose the configured container', () => {
  const host = document.createElement('div')
  const theme = resolveStyleTheme({
    themeName: 'lightStock',
    extraThemes: { lightStock: {} },
    configTheme: {
      components: { MuiPopper: { defaultProps: { container: () => host } } },
    },
  })

  expect(typeof theme.portalContainer).toBe('function')
})

test('renders a link in its content as plain text, since nothing in it can be clicked', async () => {
  const { findByText, queryByRole } = render(
    <BaseTooltip>
      <SanitizedHTML html='ID: <a href="https://example.com/x">EH38E1</a>' />
    </BaseTooltip>,
  )
  expect(await findByText('ID: EH38E1')).toBeTruthy()
  expect(queryByRole('link')).toBeNull()
})
