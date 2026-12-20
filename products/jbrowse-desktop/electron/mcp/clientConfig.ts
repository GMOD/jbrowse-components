// The AppImage file this process runs from, or undefined. Its runtime mounts it
// (/tmp/.mount_XXXX, $APPDIR), runs the binary inside, and puts the file's own
// path in $APPIMAGE. Both are inherited by anything the app or a shell it
// started launches, so $APPIMAGE is only this process's when execPath is under
// this mount — an extracted AppImage run from such a shell is not in an AppImage
// at all.
export function appImagePath(
  execPath: string,
  env: { APPIMAGE?: string; APPDIR?: string },
) {
  const appDir = env.APPDIR?.replace(/\/+$/, '')
  return appDir && execPath.startsWith(`${appDir}/`) ? env.APPIMAGE : undefined
}

// The text a person pastes to connect an MCP client to this install. The
// website quotes three platform-specific binary paths and a fourth form for a
// source checkout; the app knows which one it is. Inside an AppImage execPath is
// in its temporary mount, gone once the app quits, so the command is the
// AppImage file itself (appImagePath). Its AppRun adds --no-sandbox ahead of
// --mcp, which launchMode still reads as an MCP launch.
export function mcpCommand({
  execPath,
  env,
  packaged,
  mcpServerScript,
}: {
  execPath: string
  env: { APPIMAGE?: string; APPDIR?: string }
  packaged: boolean
  mcpServerScript: string
}) {
  return packaged
    ? { command: appImagePath(execPath, env) ?? execPath, args: ['--mcp'] }
    : { command: 'node', args: [mcpServerScript] }
}

export function mcpClientConfigJson(command: ReturnType<typeof mcpCommand>) {
  return JSON.stringify({ mcpServers: { jbrowse: command } }, null, 2)
}

export function claudeCodeAddCommand(command: ReturnType<typeof mcpCommand>) {
  return `claude mcp add jbrowse -s user -- ${[command.command, ...command.args]
    .map(part => JSON.stringify(part))
    .join(' ')}`
}
