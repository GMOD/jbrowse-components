// The text a person pastes to connect an MCP client to this install. The
// website quotes three platform-specific binary paths and a fourth form for a
// source checkout; the app knows which one it is. Inside an AppImage execPath is
// the binary in the AppImage's temporary mount (/tmp/.mount_XXXX), which is gone
// once the app quits, so the command is the AppImage file itself, whose path its
// runtime puts in $APPIMAGE. Its AppRun adds --no-sandbox ahead of --mcp, which
// launchMode still reads as an MCP launch.
export function mcpCommand({
  execPath,
  appImage,
  packaged,
  mcpServerScript,
}: {
  execPath: string
  appImage: string | undefined
  packaged: boolean
  mcpServerScript: string
}) {
  return packaged
    ? { command: appImage || execPath, args: ['--mcp'] }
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
