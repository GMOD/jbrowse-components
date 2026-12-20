import {
  claudeCodeAddCommand,
  mcpClientConfigJson,
  mcpCommand,
} from './clientConfig.ts'

const packaged = mcpCommand({
  execPath: '/Applications/JBrowse 2.app/Contents/MacOS/JBrowse 2',
  appImage: undefined,
  packaged: true,
  mcpServerScript: '/checkout/build/mcpServer.js',
})
const checkout = mcpCommand({
  execPath: '/checkout/node_modules/electron/dist/Electron',
  appImage: undefined,
  packaged: false,
  mcpServerScript: '/checkout/build/mcpServer.js',
})

test('a packaged app is its own binary with --mcp', () => {
  expect(JSON.parse(mcpClientConfigJson(packaged))).toEqual({
    mcpServers: {
      jbrowse: {
        command: '/Applications/JBrowse 2.app/Contents/MacOS/JBrowse 2',
        args: ['--mcp'],
      },
    },
  })
})

test('an AppImage is the AppImage file, not the binary in its temporary mount', () => {
  expect(
    mcpCommand({
      execPath: '/tmp/.mount_jbrowsAbC123/jbrowse-desktop.bin',
      appImage: '/home/me/Apps/jbrowse-desktop.AppImage',
      packaged: true,
      mcpServerScript:
        '/tmp/.mount_jbrowsAbC123/resources/app.asar/build/mcpServer.js',
    }),
  ).toEqual({
    command: '/home/me/Apps/jbrowse-desktop.AppImage',
    args: ['--mcp'],
  })
})

test('a source checkout points at the built stdio server, not the electron binary', () => {
  expect(checkout).toEqual({
    command: 'node',
    args: ['/checkout/build/mcpServer.js'],
  })
})

test('the Claude Code command quotes a path with spaces', () => {
  expect(claudeCodeAddCommand(packaged)).toBe(
    'claude mcp add jbrowse -s user -- "/Applications/JBrowse 2.app/Contents/MacOS/JBrowse 2" "--mcp"',
  )
})
