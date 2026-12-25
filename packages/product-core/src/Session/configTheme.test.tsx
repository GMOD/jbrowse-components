import PluginManager from '@jbrowse/core/PluginManager'
import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { types } from '@jbrowse/mobx-state-tree'
import { SvgIcon, ThemeProvider } from '@mui/material'
import { render } from '@testing-library/react'

import { ThemeManagerSessionMixin } from './Themes.ts'

const JBrowseModel = types.model('JBrowse', {
  configuration: ConfigurationSchema('Root', {
    theme: { type: 'frozen', defaultValue: {} },
    extraThemes: { type: 'frozen', defaultValue: {} },
  }),
})

function makeSession(configuration: Record<string, unknown>) {
  const pluginManager = new PluginManager([])
    .createPluggableElements()
    .configure()
  return types
    .compose(
      types.model({ jbrowse: JBrowseModel }),
      ThemeManagerSessionMixin(pluginManager),
    )
    .create({ jbrowse: { configuration } }, { pluginManager })
}

const components = { MuiSvgIcon: { defaultProps: { component: 'iframe' } } }

// each is a place Material UI reads component props or an attribute from
const themes = {
  components: { components },
  'a color scheme': { colorSchemes: { light: { components } } },
  cssVariables: { cssVariables: { components } },
  'an attribute on <html>': {
    colorSchemes: { light: true },
    cssVariables: { colorSchemeSelector: '[onclick=marker]' },
  },
}

// createJBrowseTheme caches by `theme` alone, so each extraThemes row names its
// own or it would be handed the row before's theme
const configs = Object.entries(themes).flatMap(([where, theme]) => [
  [`theme: ${where}`, { theme }] as const,
  [
    `extraThemes: ${where}`,
    { theme: { name: where }, extraThemes: { default: theme } },
  ] as const,
])

let warn: jest.SpyInstance

beforeEach(() => {
  localStorage.clear()
  document.documentElement.removeAttribute('onclick')
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  jest.restoreAllMocks()
})

test.each(configs)('%s cannot change what the app renders', (_, config) => {
  const { theme } = makeSession(config)
  render(
    <ThemeProvider theme={theme}>
      <SvgIcon />
    </ThemeProvider>,
  )
  expect(document.querySelector('svg')).toBeTruthy()
  expect(document.querySelector('iframe')).toBeNull()
  expect(document.documentElement.getAttributeNames()).not.toContain('onclick')
  expect(warn).toHaveBeenCalled()
})

test("a config's palette and style overrides still draw", () => {
  const { theme } = makeSession({
    theme: {
      palette: { primary: { main: '#888888' } },
      components: {
        MuiSvgIcon: { styleOverrides: { root: { color: 'rgb(1, 2, 3)' } } },
      },
    },
  })
  render(
    <ThemeProvider theme={theme}>
      <SvgIcon />
    </ThemeProvider>,
  )
  expect(theme.palette.primary.main).toBe('#888888')
  expect(getComputedStyle(document.querySelector('svg')!).color).toBe(
    'rgb(1, 2, 3)',
  )
  expect(warn).not.toHaveBeenCalled()
})

test('a components entry that is not an object is left out', () => {
  const { theme } = makeSession({
    theme: { components: { MuiRating: null, mergeClassNameAndStyle: false } },
  })
  expect(theme.components).not.toHaveProperty('MuiRating')
  expect(theme.components).not.toHaveProperty('mergeClassNameAndStyle')
})
