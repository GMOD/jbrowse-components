import PluginManager from '@jbrowse/core/PluginManager'
import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { SvgThemeProviders } from '@jbrowse/core/svg/SvgThemeProviders'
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
    .model('Root', {
      session: types.compose(
        types.model({ jbrowse: JBrowseModel }),
        ThemeManagerSessionMixin(pluginManager),
      ),
    })
    .create({ session: { jbrowse: { configuration } } }, { pluginManager })
    .session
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

const configs = Object.entries(themes).flatMap(([where, theme]) => [
  [`theme: ${where}`, { theme }] as const,
  [`extraThemes: ${where}`, { extraThemes: { default: theme } }] as const,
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

function expectPlainIcon() {
  expect(document.querySelector('svg')).toBeTruthy()
  expect(document.querySelector('iframe')).toBeNull()
  expect(document.documentElement.getAttributeNames()).not.toContain('onclick')
}

test.each(configs)('%s cannot change what the app renders', (_, config) => {
  const { theme } = makeSession(config)
  render(
    <ThemeProvider theme={theme}>
      <SvgIcon />
    </ThemeProvider>,
  )
  expectPlainIcon()
  expect(warn).toHaveBeenCalled()
})

test.each(configs)('%s cannot change what an export renders', (_, config) => {
  render(
    <SvgThemeProviders theme={makeSession(config).getActiveThemeOptions()}>
      <SvgIcon />
    </SvgThemeProviders>,
  )
  expectPlainIcon()
})

test("a config's style overrides and variants still draw", () => {
  const { theme } = makeSession({
    theme: {
      components: {
        MuiSvgIcon: {
          styleOverrides: { root: { color: 'rgb(1, 2, 3)' } },
          variants: [{ props: {}, style: { opacity: 0.5 } }],
        },
      },
    },
  })
  render(
    <ThemeProvider theme={theme}>
      <SvgIcon />
    </ThemeProvider>,
  )
  const style = getComputedStyle(document.querySelector('svg')!)
  expect([style.color, style.opacity]).toEqual(['rgb(1, 2, 3)', '0.5'])
  expect(warn).not.toHaveBeenCalled()
})

test('a components entry that is not an object is left out', () => {
  const { theme } = makeSession({
    theme: { components: { MuiRating: null, mergeClassNameAndStyle: false } },
  })
  expect(theme.components).not.toHaveProperty('MuiRating')
  expect(theme.components).not.toHaveProperty('mergeClassNameAndStyle')
})
