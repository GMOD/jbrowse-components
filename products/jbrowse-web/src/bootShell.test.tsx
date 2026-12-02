import { Component, useState } from 'react'

import fs from 'node:fs'
import path from 'node:path'

import { LogoFull } from '@jbrowse/core/ui/Logo'
import { createJBrowseTheme } from '@jbrowse/core/ui/theme'
import { storedThemeArgs } from '@jbrowse/product-core'
import { act, render } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'

import { useBootShell } from './bootShell.ts'
import { rememberBootShell } from './rememberBootShell.ts'

import type { ReactNode } from 'react'

function Hold() {
  return useBootShell() ? null : <span>spinner</span>
}

const flush = () => act(async () => {})
const shell = () => document.getElementById('boot-shell')

beforeEach(() => {
  document.documentElement.classList.remove('no-boot-shell')
  document.body.insertAdjacentHTML('afterbegin', '<div id="boot-shell"></div>')
})

afterEach(() => {
  shell()?.remove()
})

test('a loading state holds the shell instead of drawing a spinner', async () => {
  const { queryByText } = render(<Hold />)
  await flush()
  expect(shell()).not.toBeNull()
  expect(queryByText('spinner')).toBeNull()
})

test('one loading state handing over to another keeps the shell', async () => {
  let swap = () => {}
  function Swap() {
    const [second, setSecond] = useState(false)
    swap = () => {
      setSecond(true)
    }
    return second ? (
      <div>
        <Hold key="b" />
      </div>
    ) : (
      <Hold key="a" />
    )
  }
  render(<Swap />)
  act(() => {
    swap()
  })
  await flush()
  expect(shell()).not.toBeNull()
})

test('the app replacing the last loading state removes the shell', async () => {
  let done = () => {}
  function App() {
    const [ready, setReady] = useState(false)
    done = () => {
      setReady(true)
    }
    return ready ? <span>app</span> : <Hold />
  }
  render(<App />)
  act(() => {
    done()
  })
  await flush()
  expect(shell()).toBeNull()
})

test('a throw that tears the tree down removes the shell', async () => {
  class Boundary extends Component<{ children: ReactNode }> {
    state = { failed: false }
    static getDerivedStateFromError() {
      return { failed: true }
    }
    render() {
      return this.state.failed ? <span>error</span> : this.props.children
    }
  }
  let fail = () => {}
  function Thrower() {
    const [broken, setBroken] = useState(false)
    fail = () => {
      setBroken(true)
    }
    if (broken) {
      throw new Error('boom')
    }
    return <Hold />
  }
  jest.spyOn(console, 'error').mockImplementation(() => {})
  render(
    <Boundary>
      <Thrower />
    </Boundary>,
  )
  act(() => {
    fail()
  })
  await flush()
  expect(shell()).toBeNull()
})

describe("index.html's theme check", () => {
  const html = fs.readFileSync(
    path.join(__dirname, '../public/index.html'),
    'utf8',
  )
  const script = /<script id="boot-shell-theme">([\s\S]*?)<\/script>/.exec(
    html,
  )![1]!
  const hidden = () =>
    document.documentElement.classList.contains('no-boot-shell')

  beforeEach(() => {
    window.name = ''
  })

  afterEach(() => {
    localStorage.clear()
  })

  // global scope, as the browser runs a classic script: a top-level `var name`
  // there is `window.name`, which reads back the string "null"
  const run = () => {
    // eslint-disable-next-line no-eval
    ;(0, eval)(script)
  }

  test('a fresh visitor gets the shell', () => {
    run()
    expect(hidden()).toBe(false)
  })

  // Chrome's window.name setter turns a stored null into "null", which hid the
  // shell for everyone; jsdom's does not, so the check is on the globals
  test('it leaves the page globals alone', () => {
    const before = { keys: Object.keys(window), name: window.name }
    run()
    expect({ keys: Object.keys(window), name: window.name }).toEqual(before)
  })

  const dark = () =>
    document.documentElement.classList.contains('boot-shell-dark')

  afterEach(() => {
    const root = document.documentElement
    root.classList.remove('boot-shell-dark')
    root.removeAttribute('style')
    delete root.dataset.bootShell
    Reflect.deleteProperty(window, 'matchMedia')
  })

  // jsdom ships no matchMedia, and the script and the session both read it
  const osPrefersDark = (prefersDark: boolean) => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: (query: string) => ({
        matches: prefersDark && query === '(prefers-color-scheme: dark)',
      }),
    })
  }

  const cases = [
    {},
    { themeName: 'default', themeMode: 'light' },
    { themeName: 'lightStock' },
    { themeName: 'darkMinimal' },
    { themeName: 'stock', themeMode: 'dark' },
    { themeMode: 'dark' },
    { themeMode: 'system' },
    { themeMode: 'sepia' },
    { themeMode: 'system', themeModeOverride: 'dark' },
    { themeMode: 'system', themeModeOverride: 'light' },
    { themeMode: 'light', themeModeOverride: 'dark' },
    { themeModeOverride: 'dark' },
  ]

  test.each(cases.flatMap(stored => [false, true].map(os => [stored, os])))(
    'stored %j with an OS preferring dark %s draws what the session will',
    (stored, prefersDark) => {
      osPrefersDark(prefersDark as boolean)
      for (const [key, value] of Object.entries(stored)) {
        localStorage.setItem(key, value)
      }
      run()
      const { themeName, mode } = storedThemeArgs()
      expect({ hidden: hidden(), dark: dark() }).toEqual(
        themeName === 'default' && (mode === 'light' || mode === 'dark')
          ? { hidden: false, dark: mode === 'dark' }
          : { hidden: true, dark: false },
      )
    },
  )

  const shellColor = (name: string) =>
    document.documentElement.style.getPropertyValue(`--boot-shell-${name}`)

  const boot = (theme: ReturnType<typeof createJBrowseTheme>) => {
    run()
    rememberBootShell(theme)
    document.documentElement.removeAttribute('style')
    document.documentElement.classList.remove(
      'boot-shell-dark',
      'no-boot-shell',
    )
    run()
  }

  test("the next boot paints the colors a config's theme drew", () => {
    boot(createJBrowseTheme({ palette: { primary: { main: '#311b92' } } }))
    expect(shellColor('bar')).toBe('#311b92')
    expect(hidden()).toBe(false)
  })

  test('the next boot paints a named theme instead of hiding the shell', () => {
    osPrefersDark(false)
    localStorage.setItem('themeName', 'stock')
    localStorage.setItem('themeMode', 'dark')
    const { themeName, mode } = storedThemeArgs()
    const theme = createJBrowseTheme(undefined, undefined, themeName, mode)
    boot(theme)
    expect(shellColor('bar')).toBe(theme.palette.primary.main)
    expect({ hidden: hidden(), dark: dark() }).toEqual({
      hidden: false,
      dark: true,
    })
  })

  test('a boot under another config ignores the saved colors', () => {
    boot(createJBrowseTheme({ palette: { primary: { main: '#311b92' } } }))
    window.location.hash = 'config=other.json'
    document.documentElement.removeAttribute('style')
    run()
    window.location.hash = ''
    expect(shellColor('bar')).toBe('')
  })

  test('a theme switched mid-session leaves the saved colors alone', () => {
    run()
    rememberBootShell(
      createJBrowseTheme({ palette: { primary: { main: '#311b92' } } }),
    )
    rememberBootShell(
      createJBrowseTheme({ palette: { primary: { main: '#b71c1c' } } }),
    )
    run()
    expect(shellColor('bar')).toBe('#311b92')
  })
})

test('a stored non-default theme draws the spinner and drops the hidden shell', async () => {
  document.documentElement.classList.add('no-boot-shell')
  const { getByText } = render(<Hold />)
  await flush()
  expect(getByText('spinner')).toBeTruthy()
  expect(shell()).toBeNull()
})

test("the shell's logo is LogoFull in white", () => {
  const html = fs.readFileSync(
    path.join(__dirname, '../public/index.html'),
    'utf8',
  )
  const parse = (markup: string, selector: string) => {
    const el = new DOMParser()
      .parseFromString(markup, 'text/html')
      .querySelector(selector)!
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    const blank: Text[] = []
    while (walker.nextNode()) {
      if (!walker.currentNode.textContent?.trim()) {
        blank.push(walker.currentNode as Text)
      }
    }
    for (const node of blank) {
      node.remove()
    }
    // the formatter rewrites `fill:#fff` as `fill: #fff`; compare the CSS
    for (const styled of el.querySelectorAll<SVGElement>('[style]')) {
      styled.setAttribute('style', styled.style.cssText)
    }
    return el.outerHTML
  }
  expect(parse(html, '.boot-shell-header > svg')).toBe(
    parse(renderToStaticMarkup(<LogoFull variant="white" />), 'svg'),
  )
})
