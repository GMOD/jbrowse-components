// The Windows installer, as an NSIS program.
//
// Its own module, and taking every path and name as a parameter, for the same
// reason artifacts.ts is: config.ts reads `import.meta.dirname`, which jest's
// CJS transform cannot load, so anything importing it is untestable. Here that
// matters more than usual — this string is only otherwise parsed by the Windows
// release job, which runs on a tag after everything else has passed.
//
// The two things that check it:
//   - `pnpm check:nsis` compiles it with makensis, which is the only thing that
//     can tell you it is valid NSIS at all
//   - nsis.test.ts pins the behaviours that compile fine either way and are
//     only observable on a user's machine
//
// Escaping is the caller's job (see windows.ts): whether a path is spelled the
// Wine way or the native way depends on which compiler is about to read it, and
// that decision needs to run a subprocess.

import fs from 'fs'
import path from 'path'

export interface NsisScriptOptions {
  /** the packaged Electron tree to archive, already escaped for the compiler */
  appDir: string
  /**
   * What is inside appDir, relative to it and '/'-separated: every file, and
   * every directory. The uninstaller removes exactly these and nothing else,
   * because $INSTDIR may be a folder the user already had (see Uninstall).
   */
  appTree: { files: readonly string[]; dirs: readonly string[] }
  /** where the installer is written, already escaped */
  outputExe: string
  /** installer/uninstaller icon, already escaped */
  iconPath: string
  /** the privacy policy shown during installation, already escaped */
  privacyNoticeFile: string
  /** basename of the file a cleared usage-reporting box writes into resources */
  analyticsOptOutFile: string
  /** the executable's basename inside appDir, without .exe */
  appName: string
  /** the user-visible name: install dir, shortcuts, Add/Remove Programs */
  productName: string
  version: string
  /** url scheme to claim, so an "open in Desktop" link launches this install */
  protocol: string
  /** file extension to claim, so a saved session opens on double-click */
  sessionExtension: string
}

// Windows names a file type by a "ProgID" key under Software\Classes, which the
// extension key then points at. It may not contain spaces, so it cannot just be
// the product name.
function progIdFor(productName: string) {
  return `${productName.replaceAll(/[^A-Za-z0-9]/g, '')}.Session`
}

// SHCNE_ASSOCCHANGED. Explorer caches associations, so a new one is not visible
// — no icon, no double-click — until something tells the shell to reread them.
const NOTIFY_SHELL =
  "System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'"

// Every file and directory under `dir`, relative and '/'-separated: what the
// installer copies, and so the only things its uninstaller may remove.
export function packagedTree(dir: string) {
  const files: string[] = []
  const dirs: string[] = []
  for (const entry of fs.readdirSync(dir, {
    recursive: true,
    withFileTypes: true,
  })) {
    const rel = path
      .relative(dir, path.join(entry.parentPath, entry.name))
      .split(path.sep)
      .join('/')
    ;(entry.isDirectory() ? dirs : files).push(rel)
  }
  return { files, dirs }
}

// A relative path from appTree, as an $INSTDIR path in an NSIS string. `$` is
// NSIS's escape character; a quote cannot occur in a Windows file name.
function instPath(rel: string) {
  return `$INSTDIR\\${rel.replaceAll('/', '\\').replaceAll('$', '$$$$')}`
}

// Ends every `jbrowse-desktop.exe --mcp` running from this install. An MCP
// client (Claude Desktop, Claude Code) starts one as its stdio server and keeps
// it for as long as the client runs — it outlives the app, deliberately, and
// reconnects to whichever app comes up next (stdioServer.ts) — so it holds a
// lock on the exe and its DLLs that no amount of waiting releases, and File
// then fails mid-copy. It holds no state, so ending it loses nothing; the
// client reports the server gone and the user reconnects it.
//
// Only --mcp processes, and only this install's: the app itself may be busy
// saving the session as it quits, and an exe of the same name elsewhere is
// another install. The path travels in an environment variable rather than
// the PowerShell source, where a quote in it (C:\Users\O'Brien) would break
// the string.
function stopMcpHelpers(appName: string) {
  const exe = `$_.Name -eq '${appName}.exe'`
  const ps = [
    '$all = @(Get-CimInstance Win32_Process -OperationTimeoutSec 15)',
    // argument-shaped, quoted or not; \x22 is a double quote, which would
    // otherwise end the -Command argument it sits in
    `$tree = @($all | Where-Object { ${exe} -and $_.ExecutablePath -and $_.ExecutablePath.StartsWith($env:JBROWSE_INSTDIR + '\\', 'OrdinalIgnoreCase') -and $_.CommandLine -match '(^|\\s)\\x22?--mcp\\x22?(\\s|$)' } | ForEach-Object { $_.ProcessId })`,
    // and its Chromium children (GPU, network, crashpad): the same exe, without
    // --mcp on their command line, and each holding the same lock
    `do { $kids = @($all | Where-Object { ${exe} -and $tree -contains $_.ParentProcessId -and $tree -notcontains $_.ProcessId } | ForEach-Object { $_.ProcessId }); $tree += $kids } while ($kids)`,
    'if ($tree) { Stop-Process -Id $tree -Force -ErrorAction SilentlyContinue; Wait-Process -Id $tree -Timeout 10 -ErrorAction SilentlyContinue }',
  ]
    .join('; ')
    .replaceAll('$', '$$$$')
  // -InputFormat None: nsExec never closes the child's stdin, and PowerShell
  // otherwise waits on it after the script
  return `System::Call 'Kernel32::SetEnvironmentVariable(t "JBROWSE_INSTDIR", t "$INSTDIR")'
  nsExec::Exec \`"$SYSDIR\\WindowsPowerShell\\v1.0\\powershell.exe" -NoProfile -NonInteractive -InputFormat None -ExecutionPolicy Bypass -Command "${ps}"\`
  Pop $0`
}

export function createNsisScript({
  appDir,
  appTree,
  outputExe,
  iconPath,
  privacyNoticeFile,
  analyticsOptOutFile,
  appName,
  productName,
  version,
  protocol,
  sessionExtension,
}: NsisScriptOptions) {
  const progId = progIdFor(productName)
  // deepest first, so each is empty by the time it is reached
  const dirs = [...appTree.dirs].sort(
    (a, b) => b.split('/').length - a.split('/').length,
  )
  return `
Unicode true
SetCompressor /SOLID lzma

!include "MUI2.nsh"
!include "FileFunc.nsh"
!include "LogicLib.nsh"
!include "Sections.nsh"

Name "${productName}"
OutFile "${outputExe}"
; Per-user install: no admin/UAC, so electron-updater can apply background
; updates silently instead of raising a UAC prompt on every update. Location and
; registry hive (HKCU) mirror electron-builder's default per-user NSIS target.
InstallDir "$LOCALAPPDATA\\Programs\\${productName}"
; The directory page lets a user install elsewhere, and electron-updater runs
; an update with no /D, so without this the update landed in the default folder
; beside the first install and left the shortcuts and the opt-out file behind.
InstallDirRegKey HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${productName}" "InstallLocation"
RequestExecutionLevel user

!define MUI_ICON "${iconPath}"
!define MUI_UNICON "${iconPath}"

; The privacy policy on screen, and a box to turn off what it describes: both
; are conditions of the SignPath Foundation certificate this installer is signed
; with (https://signpath.org/terms). The license page is the only text page MUI
; has, so it carries the policy — with the agreement wording replaced, since
; there is nothing here to agree to.
!define MUI_LICENSEPAGE_TEXT_TOP "How ${productName} reports usage. The next page can turn it off."
!define MUI_LICENSEPAGE_TEXT_BOTTOM "Click Next to continue."
!define MUI_LICENSEPAGE_BUTTON "Next"
!insertmacro MUI_PAGE_LICENSE "${privacyNoticeFile}"

!define MUI_COMPONENTSPAGE_TEXT_TOP "Clear the box below to stop ${productName} sending the anonymous usage report described on the previous page."
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "English"

; Waits, up to TRIES quarter-seconds, until nothing is running the exe: a
; running exe is locked against writing, so opening it for append is the test.
; Append mode would create the file, hence the existence test.
!macro WaitForExeUnlocked TRIES
  \${If} \${FileExists} "$INSTDIR\\${appName}.exe"
    StrCpy $R2 0
    \${Do}
      ClearErrors
      FileOpen $R3 "$INSTDIR\\${appName}.exe" a
      \${IfNot} \${Errors}
        FileClose $R3
        \${Break}
      \${EndIf}
      Sleep 250
      IntOp $R2 $R2 + 1
    \${LoopUntil} $R2 >= \${TRIES}
  \${EndIf}
!macroend

Section "${productName}" SecApp
  SectionIn RO
  ; An MCP client's --mcp helper never lets go of the exe on its own; on any
  ; install, interactive or not, it has to be ended first (see stopMcpHelpers).
  ${stopMcpHelpers(appName)}

  ; electron-updater spawns this with --updated and *then* quits the app it is
  ; replacing, and Windows holds an unshareable write lock on a running exe, so
  ; \`File\` loses the race and aborts a silent install with no window to report
  ; it in. Wait for the lock instead — only on the update path, since an
  ; interactive install can ask the user to close the app.
  \${GetParameters} $R0
  ClearErrors
  \${GetOptions} $R0 "--updated" $R1
  \${IfNot} \${Errors}
    !insertmacro WaitForExeUnlocked 240
  \${EndIf}

  SetOutPath $INSTDIR

  ; Copy all files from the app directory
  File /r "${appDir}\\*.*"

  ; Create uninstaller
  WriteUninstaller "$INSTDIR\\Uninstall.exe"

  ; Create Start Menu shortcut
  CreateDirectory "$SMPROGRAMS\\${productName}"
  CreateShortcut "$SMPROGRAMS\\${productName}\\${productName}.lnk" "$INSTDIR\\${appName}.exe"
  CreateShortcut "$SMPROGRAMS\\${productName}\\Uninstall.lnk" "$INSTDIR\\Uninstall.exe"

  ; Create Desktop shortcut
  CreateShortcut "$DESKTOP\\${productName}.lnk" "$INSTDIR\\${appName}.exe"

  ; Write registry keys for Add/Remove Programs
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${productName}" "DisplayName" "${productName}"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${productName}" "UninstallString" "$INSTDIR\\Uninstall.exe"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${productName}" "DisplayIcon" "$INSTDIR\\${appName}.exe"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${productName}" "Publisher" "JBrowse Team"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${productName}" "DisplayVersion" "${version}"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${productName}" "InstallLocation" "$INSTDIR"

  ; Register the ${protocol}:// url scheme, so an "open in Desktop" link
  ; on a web page launches this install. macOS gets this from Info.plist and
  ; Linux from the .desktop file; on Windows it is registry-only.
  WriteRegStr HKCU "Software\\Classes\\${protocol}" "" "URL:${productName} Protocol"
  WriteRegStr HKCU "Software\\Classes\\${protocol}" "URL Protocol" ""
  WriteRegStr HKCU "Software\\Classes\\${protocol}\\DefaultIcon" "" "$INSTDIR\\${appName}.exe,0"
  WriteRegStr HKCU "Software\\Classes\\${protocol}\\shell\\open\\command" "" '"$INSTDIR\\${appName}.exe" "%1"'

  ; Associate ${sessionExtension}, so double-clicking a saved session opens it.
  ; The app has always been able to open one from argv (see findLaunchTarget)
  ; and "Save session as..." forces this extension precisely so a session is
  ; identifiable — but on Windows nothing connected the two, and Explorer had
  ; no idea what the file was. Registered as a ProgID that the extension points
  ; at, which is the shape Windows expects; ${sessionExtension} alone with a
  ; command under it is the old Win3.1 form and does not get an icon.
  ;
  ; .json is deliberately NOT claimed even though the app opens those too: it is
  ; the most common config format on the machine, and taking the default for all
  ; of them is not something an install should do.
  WriteRegStr HKCU "Software\\Classes\\${progId}" "" "${productName} Session"
  WriteRegStr HKCU "Software\\Classes\\${progId}\\DefaultIcon" "" "$INSTDIR\\${appName}.exe,0"
  WriteRegStr HKCU "Software\\Classes\\${progId}\\shell\\open\\command" "" '"$INSTDIR\\${appName}.exe" "%1"'
  WriteRegStr HKCU "Software\\Classes\\${sessionExtension}" "" "${progId}"
  ; also list it under "Open with", which is where the user goes when something
  ; else has taken the default
  WriteRegStr HKCU "Software\\Classes\\${sessionExtension}\\OpenWithProgids" "${progId}" ""
  ${NOTIFY_SHELL}

  ; Get installed size
  \${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${productName}" "EstimatedSize" "$0"

SectionEnd

; Installs nothing — the checkbox is the whole point, and the hidden section
; below reads its state. Checked by default, which is what the policy on the
; first page describes.
Section "Send anonymous usage reports" SecAnalytics
SectionEnd

; A leading '-' hides a section from the components page and runs it
; unconditionally. Both of these have to run after SecAnalytics, because a
; section's index constant does not exist until the section is declared.

Section -AnalyticsChoice
  ; The usage-reporting choice, as the file analyticsOptOut.ts reads. Only when
  ; the user was actually asked: a background update runs this installer
  ; silently, where the section states are the defaults — so acting on them
  ; would switch reporting back on at every update for everyone who turned it
  ; off.
  \${IfNot} \${Silent}
    \${If} \${SectionIsSelected} \${SecAnalytics}
      Delete "$INSTDIR\\resources\\${analyticsOptOutFile}"
    \${Else}
      FileOpen $0 "$INSTDIR\\resources\\${analyticsOptOutFile}" w
      FileClose $0
    \${EndIf}
  \${EndIf}
SectionEnd

Section -Relaunch
  ; electron-updater applies a background update by running this installer
  ; silently with --force-run (autoUpdater.ts calls quitAndInstall(true, true)).
  ; Relaunch the app so a background update does not leave the user with no
  ; window; a normal interactive install has no --force-run and does not.
  ;
  ; Last, so the app it starts reads an install that is already complete —
  ; the section above is what it would otherwise race.
  \${GetParameters} $R0
  ClearErrors
  \${GetOptions} $R0 "--force-run" $R1
  \${IfNot} \${Errors}
    Exec '"$INSTDIR\\${appName}.exe"'
  \${EndIf}
SectionEnd

Section "Uninstall"
  ${stopMcpHelpers(appName)}

  ; Briefly, for the helpers just ended (and their Chromium children) to let go
  ; of the exe: deleting it while locked fails silently, and the folder
  ; would stay with it.
  !insertmacro WaitForExeUnlocked 40

  ; Step out of $INSTDIR before removing it. RMDir cannot remove the current
  ; working directory, and the uninstaller runs from $INSTDIR.
  SetOutPath $TEMP

  ; Exactly what the installer put here, by name, and never recursively: the
  ; directory page accepts any folder, so $INSTDIR may be one the user already
  ; had (D:\\Tools), and a recursive removal took everything in it. Every update
  ; rewrites this uninstaller, so an install from an older version that was
  ; put in such a folder is made safe by its next update too. A directory goes
  ; only once it is empty — so anything else in it stays, and so does it.
  ;
  ; The cost: a file an older version shipped and this one does not survives
  ; the uninstall, and keeps the folder with it.
${appTree.files.map(f => `  Delete "${instPath(f)}"`).join('\n')}
  Delete "$INSTDIR\\resources\\${analyticsOptOutFile}"
${dirs.map(d => `  RMDir "${instPath(d)}"`).join('\n')}

  ; Windows holds a lock on the running Uninstall.exe, so it cannot be deleted
  ; now, nor $INSTDIR while it is in there. Both go at the next reboot. Nothing
  ; prompts for one: there is no finish page to raise it.
  Delete /REBOOTOK "$INSTDIR\\Uninstall.exe"
  RMDir /REBOOTOK "$INSTDIR"

  ; Remove Start Menu items
  Delete "$SMPROGRAMS\\${productName}\\${productName}.lnk"
  Delete "$SMPROGRAMS\\${productName}\\Uninstall.lnk"
  RMDir "$SMPROGRAMS\\${productName}"

  ; Remove Desktop shortcut
  Delete "$DESKTOP\\${productName}.lnk"

  ; Remove registry keys
  DeleteRegKey HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${productName}"
  DeleteRegKey HKCU "Software\\Classes\\${protocol}"

  ; The file association. The ProgID is ours and goes unconditionally. The
  ; ${sessionExtension} key is not: another application (or a newer JBrowse
  ; install) may have taken the default since, and removing it then would leave
  ; ${sessionExtension} associated with nothing on the way out of an app the
  ; user was not even uninstalling.
  ;
  ; So every removal below names one value of ours, and the keys go only once
  ; they are empty. DeleteRegKey on the extension would be recursive, and
  ; OpenWithProgids is a *list* — one entry per application that can open the
  ; type — so taking the key would take other applications' entries with it.
  ; That is the same harm the paragraph above refuses, one level down.
  DeleteRegKey HKCU "Software\\Classes\\${progId}"
  DeleteRegValue HKCU "Software\\Classes\\${sessionExtension}\\OpenWithProgids" "${progId}"
  DeleteRegKey /ifempty HKCU "Software\\Classes\\${sessionExtension}\\OpenWithProgids"
  ReadRegStr $0 HKCU "Software\\Classes\\${sessionExtension}" ""
  \${If} $0 == "${progId}"
    DeleteRegValue HKCU "Software\\Classes\\${sessionExtension}" ""
  \${EndIf}
  DeleteRegKey /ifempty HKCU "Software\\Classes\\${sessionExtension}"
  ${NOTIFY_SHELL}
SectionEnd
`
}
