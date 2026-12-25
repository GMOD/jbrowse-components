import type { ThemeMap } from '@jbrowse/core/ui/theme'

type ConfigTheme = ThemeMap[string]

const THEME_KEYS = [
  'name',
  'palette',
  'typography',
  'spacing',
  'shape',
  'breakpoints',
  'shadows',
  'transitions',
  'zIndex',
  'mixins',
] as const satisfies (keyof ConfigTheme)[]

const COMPONENT_KEYS = ['styleOverrides', 'variants']

function pick(from: object, keys: readonly string[], path: string) {
  const entries = Object.entries(from)
  const ignored = entries.filter(([key]) => !keys.includes(key))
  if (ignored.length) {
    console.warn(
      `${path} sets ${ignored.map(([key]) => key).join(', ')}, which a config's theme cannot: it takes ${keys.join(', ')}`,
    )
  }
  return Object.fromEntries(entries.filter(([key]) => keys.includes(key)))
}

/**
 * A config file's theme, down to what Material UI turns into CSS. Anyone can
 * write a config and link to it, and the rest of a theme reaches the page as
 * component props and element attributes, so only the keys listed here pass.
 */
export function stylingOnly(theme: ConfigTheme, path: string): ConfigTheme {
  const { components, ...rest } = theme
  return {
    ...pick(rest, THEME_KEYS, path),
    ...(components
      ? {
          components: Object.fromEntries(
            Object.entries<unknown>({ ...components }).flatMap(
              ([name, component]) =>
                component && typeof component === 'object'
                  ? [
                      [
                        name,
                        pick(
                          component,
                          COMPONENT_KEYS,
                          `${path}.components.${name}`,
                        ),
                      ],
                    ]
                  : [],
            ),
          ),
        }
      : {}),
  }
}
