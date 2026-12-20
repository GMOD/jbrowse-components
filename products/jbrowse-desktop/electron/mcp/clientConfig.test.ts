import {
  appImagePath,
  claudeCodeAddCommand,
  mcpClientConfigJson,
  mcpCommand,
} from './clientConfig.ts'

const packaged = mcpCommand({
  execPath: '/Applications/JBrowse 2.app/Contents/MacOS/JBrowse 2',
  env: {},
  packaged: true,
  mcpServerScript: '/checkout/build/mcpServer.js',
})
const checkout = mcpCommand({
  execPath: '/checkout/node_modules/electron/dist/Electron',
  env: {},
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
      env: {
        APPIMAGE: '/home/me/Apps/jbrowse-desktop.AppImage',
        APPDIR: '/tmp/.mount_jbrowsAbC123',
      },
      packaged: true,
      mcpServerScript:
        '/tmp/.mount_jbrowsAbC123/resources/app.asar/build/mcpServer.js',
    }),
  ).toEqual({
    command: '/home/me/Apps/jbrowse-desktop.AppImage',
    args: ['--mcp'],
  })
})

// a shell started from one AppImage hands $APPIMAGE and $APPDIR to whatever it
// runs next, such as an --appimage-extract'ed copy, which is no AppImage
test('$APPIMAGE counts only when this binary is inside its mount', () => {
  const env = {
    APPIMAGE: '/home/me/Apps/other.AppImage',
    APPDIR: '/tmp/.mount_otherXyz',
  }
  expect(
    appImagePath('/home/me/squashfs-root/jbrowse-desktop.bin', env),
  ).toBeUndefined()
  expect(
    appImagePath('/tmp/.mount_otherXyz2/jbrowse-desktop.bin', env),
  ).toBeUndefined()
  expect(
    appImagePath('/tmp/.mount_x/jbrowse-desktop.bin', {
      APPIMAGE: '/a.AppImage',
    }),
  ).toBeUndefined()
  expect(
    appImagePath('/tmp/.mount_otherXyz/jbrowse-desktop.bin', {
      ...env,
      APPDIR: '/tmp/.mount_otherXyz/',
    }),
  ).toBe('/home/me/Apps/other.AppImage')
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
