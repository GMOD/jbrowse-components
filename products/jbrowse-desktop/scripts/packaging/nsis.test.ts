/**
 * @jest-environment node
 */

import fs from 'fs'
import os from 'os'
import path from 'path'

import { JBROWSE_PROTOCOL } from '@jbrowse/core/util/jbrowseProtocol'

import { ANALYTICS_OPT_OUT_FILE } from '../../electron/analyticsOptOut.ts'
import { SESSION_EXTENSION } from '../../electron/launchTarget.ts'
import { createNsisScript, packagedTree } from './nsisScript.ts'

// The Windows installer, as source. `pnpm check:nsis` asks the NSIS compiler
// whether this parses; these pin the handful of behaviours that compile fine
// either way and are only observable on a user's machine — where the feedback
// loop is a release, a download, and someone noticing.
//
// Literal paths and names rather than the real ones from config.ts: nothing here
// is about which directory a build happens in, and windows.ts — which owns the
// escaping, and imports config.ts — cannot be loaded under jest at all. See the
// note at the top of nsisScript.ts.
const script = () =>
  createNsisScript({
    appDir: '/tmp/app',
    appTree: {
      files: [
        'jbrowse-desktop.exe',
        'resources/app.asar',
        'resources/app.asar.unpacked/native/addon.node',
        'locales/en-US.pak',
        'locales/odd$name.pak',
      ],
      dirs: [
        'resources',
        'resources/app.asar.unpacked',
        'resources/app.asar.unpacked/native',
        'locales',
      ],
    },
    outputExe: '/tmp/out.exe',
    iconPath: '/tmp/icon.ico',
    privacyNoticeFile: '/tmp/privacy-notice.txt',
    analyticsOptOutFile: ANALYTICS_OPT_OUT_FILE,
    appName: 'jbrowse-desktop',
    productName: 'JBrowse 2',
    version: '4.4.0',
    protocol: JBROWSE_PROTOCOL,
    sessionExtension: SESSION_EXTENSION,
  })

const uninstallSection = () => script().split('Section "Uninstall"')[1]!

// RMDir cannot remove the current working directory, and the uninstaller runs
// from $INSTDIR — so without the SetOutPath the directory survived, with
// Uninstall.exe still in it, under %LOCALAPPDATA%\Programs forever.
test('the uninstaller steps out of $INSTDIR before removing it', () => {
  const uninstall = uninstallSection()

  expect(uninstall.indexOf('SetOutPath $TEMP')).toBeGreaterThan(-1)
  expect(uninstall.indexOf('SetOutPath $TEMP')).toBeLessThan(
    uninstall.indexOf('RMDir /REBOOTOK "$INSTDIR"'),
  )
})

// The directory page accepts any folder, and InstallDirRegKey remembers it, so
// $INSTDIR can be one the user already had: install into D:\Tools and an
// uninstall that ran `RMDir /r "$INSTDIR"` took everything in D:\Tools with it.
// It removes what the installer copied, by name, and a directory only once
// that leaves it empty.
describe('the uninstaller removes only what the installer put there', () => {
  test('never recursively', () => {
    expect(uninstallSection()).not.toContain('RMDir /r')
  })

  test('every packaged file by name, plus the two the installer writes', () => {
    const uninstall = uninstallSection()
    expect(uninstall).toContain('Delete "$INSTDIR\\jbrowse-desktop.exe"')
    expect(uninstall).toContain(
      'Delete "$INSTDIR\\resources\\app.asar.unpacked\\native\\addon.node"',
    )
    expect(uninstall).toContain('Delete "$INSTDIR\\locales\\en-US.pak"')
    expect(uninstall).toContain(
      `Delete "$INSTDIR\\resources\\${ANALYTICS_OPT_OUT_FILE}"`,
    )
    expect(uninstall).toContain('Delete /REBOOTOK "$INSTDIR\\Uninstall.exe"')
  })

  // a plain RMDir fails on a non-empty directory, so a parent removed before
  // its child would stay
  test('directories after their files, deepest first', () => {
    const uninstall = uninstallSection()
    const at = (line: string) => {
      const i = uninstall.indexOf(line)
      expect(i).toBeGreaterThan(-1)
      return i
    }
    const lastDelete = at('Delete "$INSTDIR\\locales\\en-US.pak"')
    const native = at('RMDir "$INSTDIR\\resources\\app.asar.unpacked\\native"')
    const unpacked = at('RMDir "$INSTDIR\\resources\\app.asar.unpacked"\n')
    const resources = at('RMDir "$INSTDIR\\resources"\n')
    expect(lastDelete).toBeLessThan(native)
    expect(native).toBeLessThan(unpacked)
    expect(unpacked).toBeLessThan(resources)
    expect(resources).toBeLessThan(at('RMDir /REBOOTOK "$INSTDIR"'))
  })

  test('the Start Menu folder by its two shortcuts, not recursively', () => {
    const uninstall = uninstallSection()
    expect(uninstall).toContain(
      'Delete "$SMPROGRAMS\\JBrowse 2\\JBrowse 2.lnk"',
    )
    expect(uninstall).toContain('RMDir "$SMPROGRAMS\\JBrowse 2"')
  })
})

// An MCP client keeps `jbrowse-desktop.exe --mcp` alive for as long as the
// client runs, across app restarts, so it holds the exe locked indefinitely:
// the --updated wait timed out and File /r failed under it, leaving a
// half-applied update and no relaunch. It holds no state, so both the
// installer and the uninstaller end it before touching a file — and only it,
// only from this install, since the app proper may still be saving a session.
describe('--mcp helpers are ended before any file is touched', () => {
  test('the installer, before the --updated wait and the copy', () => {
    const install = script().split('Section "Uninstall"')[0]!
    const stop = install.indexOf('nsExec::Exec')
    expect(stop).toBeGreaterThan(-1)
    expect(stop).toBeLessThan(install.indexOf('"--updated"'))
    expect(stop).toBeLessThan(install.indexOf('File /r'))
  })

  test('the uninstaller, before its first Delete', () => {
    const uninstall = uninstallSection()
    expect(uninstall.indexOf('nsExec::Exec')).toBeGreaterThan(-1)
    expect(uninstall.indexOf('nsExec::Exec')).toBeLessThan(
      uninstall.indexOf('Delete '),
    )
  })

  test('selects only --mcp processes running from $INSTDIR', () => {
    const text = script()
    expect(text).toContain(
      'SetEnvironmentVariable(t "JBROWSE_INSTDIR", t "$INSTDIR")',
    )
    // `$$` is NSIS for a literal `$`
    expect(text).toContain(
      "$$_.ExecutablePath.StartsWith($$env:JBROWSE_INSTDIR + '\\', 'OrdinalIgnoreCase')",
    )
    // the argument, quoted or bare — not any command line containing the
    // letters (\x22 is `"`, which would end the -Command argument)
    expect(text).toContain(
      "$$_.CommandLine -match '(^|\\s)\\x22?--mcp\\x22?(\\s|$$)'",
    )
    expect(text).toContain("$$_.Name -eq 'jbrowse-desktop.exe'")
  })

  // A helper's Chromium children (GPU, network, crashpad) run the same exe
  // with no --mcp on their command line, and keep it locked after the parent
  // is gone — so the whole tree goes, and the wait covers all of it.
  test('ends the helper with its child processes and waits on them all', () => {
    const text = script()
    expect(text).toContain('$$tree -contains $$_.ParentProcessId')
    expect(text).toContain('Stop-Process -Id $$tree -Force')
    expect(text).toContain('Wait-Process -Id $$tree -Timeout 10')
  })

  // nsExec never closes the child's stdin, and PowerShell waits on it; a WMI
  // query has no deadline of its own. Either would hang the installer.
  test('PowerShell cannot hang the installer', () => {
    const text = script()
    expect(text).toContain('-InputFormat None')
    expect(text).toContain(
      'Get-CimInstance Win32_Process -OperationTimeoutSec 15',
    )
  })

  // a Delete that finds the exe still locked fails silently, and leaves the
  // folder with it
  test('the uninstaller waits, bounded, for the exe before deleting', () => {
    const uninstall = uninstallSection()
    const wait = uninstall.indexOf('!insertmacro WaitForExeUnlocked 40')
    expect(wait).toBeGreaterThan(uninstall.indexOf('nsExec::Exec'))
    expect(wait).toBeLessThan(uninstall.indexOf('Delete '))
  })
})

// `$` is NSIS's escape character, so a file name holding one has to be doubled
// or the uninstaller deletes some other name
test('a $ in a packaged file name is escaped for NSIS', () => {
  expect(uninstallSection()).toContain(
    'Delete "$INSTDIR\\locales\\odd$$name.pak"',
  )
})

// What the uninstaller is allowed to remove is exactly what this lists, so it
// has to see nested directories, dotfiles and files with no extension.
test('packagedTree lists every file and directory, relative and /-separated', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'packaged-tree-'))
  try {
    fs.mkdirSync(path.join(dir, 'resources', 'nested'), { recursive: true })
    fs.writeFileSync(path.join(dir, 'version'), '')
    fs.writeFileSync(path.join(dir, 'resources', '.hidden'), '')
    fs.writeFileSync(path.join(dir, 'resources', 'nested', 'a.pak'), '')
    const tree = packagedTree(dir)
    expect(tree.files.toSorted()).toEqual([
      'resources/.hidden',
      'resources/nested/a.pak',
      'version',
    ])
    expect(tree.dirs.toSorted()).toEqual(['resources', 'resources/nested'])
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

// Windows is the one platform where the jbrowse:// scheme is registry-only —
// macOS gets it from Info.plist and Linux from the .desktop file — so dropping
// these lines silently stops "open in Desktop" links working on Windows alone,
// and the uninstall keys are what stops them pointing at a deleted install.
test('the installer claims the jbrowse:// scheme and the uninstall removes it', () => {
  const [install, uninstall] = script().split('Section "Uninstall"') as [
    string,
    string,
  ]

  expect(install).toContain(
    `WriteRegStr HKCU "Software\\Classes\\${JBROWSE_PROTOCOL}" "URL Protocol" ""`,
  )
  expect(install).toContain(
    `Software\\Classes\\${JBROWSE_PROTOCOL}\\shell\\open\\command`,
  )
  expect(uninstall).toContain(
    `DeleteRegKey HKCU "Software\\Classes\\${JBROWSE_PROTOCOL}"`,
  )
})

// The app has always opened a session handed to it on argv, and "Save session
// as..." forces .jbrowse so that one is identifiable — but nothing on Windows
// connected the two, so double-clicking a saved session did nothing at all.
// Like the protocol above, this is registry-only on Windows.
describe(`the ${SESSION_EXTENSION} file association`, () => {
  const install = () => script().split('Section "Uninstall"')[0]!
  const uninstall = () => script().split('Section "Uninstall"')[1]!
  const progId = 'JBrowse2.Session'

  // A bare extension key with a command under it is the Win3.1 form: it still
  // launches, but Explorer shows no icon and no type description.
  test('goes through a ProgID that the extension points at', () => {
    expect(install()).toContain(
      `WriteRegStr HKCU "Software\\Classes\\${progId}\\shell\\open\\command" "" '"$INSTDIR\\jbrowse-desktop.exe" "%1"'`,
    )
    expect(install()).toContain(
      `WriteRegStr HKCU "Software\\Classes\\${SESSION_EXTENSION}" "" "${progId}"`,
    )
    expect(install()).toContain(
      `WriteRegStr HKCU "Software\\Classes\\${progId}\\DefaultIcon"`,
    )
  })

  // A ProgID may not contain spaces, and PRODUCT_NAME ("JBrowse 2", which the
  // fixture above passes) does — so the one the script writes has to be derived
  // from it rather than be it. Asserted against the script because the deriving
  // function is module-local; asserting `'JBrowse2.Session'` has no spaces would
  // only be asking whether the literal three lines up has a space in it.
  test('the ProgID is the product name with the spaces taken out', () => {
    expect(script()).toContain(`Software\\Classes\\${progId}`)
    expect(script()).not.toContain('Software\\Classes\\JBrowse 2.Session')
  })

  // .json is the other extension findLaunchTarget accepts. Claiming it would
  // make JBrowse the default application for every config file on the machine.
  test('claims only the session extension, never .json', () => {
    expect(script()).not.toContain('Software\\Classes\\.json')
  })

  // Explorer caches associations; without the notify the new type has no icon
  // and does not open until the next logon.
  test('tells the shell associations changed, on install and uninstall', () => {
    expect(install()).toContain('SHChangeNotify')
    expect(uninstall()).toContain('SHChangeNotify')
  })

  // The ProgID is ours to delete. The extension key is shared — a newer install
  // or another app may own it by now — so removing it unconditionally would
  // break an association this uninstall has nothing to do with.
  test('the uninstall gives back the extension only if it still owns it', () => {
    expect(uninstall()).toContain(
      `DeleteRegKey HKCU "Software\\Classes\\${progId}"`,
    )
    expect(uninstall()).toContain(
      `ReadRegStr $0 HKCU "Software\\Classes\\${SESSION_EXTENSION}" ""`,
    )
    expect(uninstall()).toMatch(
      new RegExp(
        String.raw`\$\{If} \$0 == "${progId}"[\s\S]*DeleteRegValue HKCU "Software\\Classes\\${SESSION_EXTENSION}" ""[\s\S]*\$\{EndIf}`,
      ),
    )
  })

  // OpenWithProgids is a list, one entry per application that can open the
  // type, so an unconditional DeleteRegKey on the extension takes other
  // applications' entries with it — the very harm the test above exists to
  // prevent, one level down. Every removal names a value of ours; the keys go
  // only once empty.
  test('the uninstall never deletes the extension key recursively', () => {
    expect(uninstall()).not.toContain(
      `DeleteRegKey HKCU "Software\\Classes\\${SESSION_EXTENSION}"`,
    )
    expect(uninstall()).toContain(
      `DeleteRegValue HKCU "Software\\Classes\\${SESSION_EXTENSION}\\OpenWithProgids" "${progId}"`,
    )
    expect(uninstall()).toContain(
      `DeleteRegKey /ifempty HKCU "Software\\Classes\\${SESSION_EXTENSION}"`,
    )
  })
})

// A per-user install is what lets electron-updater apply a background update
// without raising UAC on every one. RequestExecutionLevel admin would move the
// install to Program Files and make each update a prompt.
test('the install is per-user, so background updates need no UAC', () => {
  expect(script()).toContain('RequestExecutionLevel user')
  expect(script()).toContain('InstallDir "$LOCALAPPDATA\\Programs\\')
  // every key it writes has to be in the hive a non-elevated install can write
  expect(script()).not.toMatch(/WriteRegStr HKLM|WriteRegDWORD HKLM/)
})

// electron-updater runs an update with no /D, so a folder chosen on the
// directory page has to come back from the registry or the update installs a
// second copy in the default one
test('an update installs into the folder the user chose', () => {
  const key =
    '"Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\JBrowse 2" "InstallLocation"'
  expect(script()).toContain(`InstallDirRegKey HKCU ${key}`)
  expect(script().split('Section "Uninstall"')[0]).toContain(
    `WriteRegStr HKCU ${key} "$INSTDIR"`,
  )
})

// electron-updater applies an update by running this installer silently with
// --force-run (autoUpdater's quitAndInstall(true, true)). Without the relaunch
// the user's app disappears mid-session and does not come back.
test('a --force-run install relaunches the app', () => {
  const install = script().split('Section "Uninstall"')[0]!

  expect(install).toContain('"--force-run"')
  expect(install).toContain('Exec \'"$INSTDIR\\jbrowse-desktop.exe"\'')
})

// electron-updater spawns the installer with --updated and then quits the app,
// so the copy starts while the old exe is still locked and `File` cannot
// overwrite it. The wait has to come before anything is written, and only on
// that flag — an interactive install over a running app is a person who can be
// asked to close it.
test('an --updated install waits for the running app to release its exe', () => {
  const install = script().split('Section "Uninstall"')[0]!
  const wait = install.indexOf('"--updated"')

  expect(wait).toBeGreaterThan(-1)
  expect(wait).toBeLessThan(install.indexOf('File /r'))
  expect(wait).toBeLessThan(install.indexOf('SetOutPath $INSTDIR'))
  // append mode on an exe another process is running is the lock test; it
  // creates the file when there is none, hence the existence guard
  expect(install).toContain('FileOpen $R3 "$INSTDIR\\jbrowse-desktop.exe" a')
  expect(install).toContain(
    '${If} ${FileExists} "$INSTDIR\\jbrowse-desktop.exe"',
  )
  // bounded, so a lock that never clears is a failed install rather than an
  // installer sitting on the machine forever
  expect(install).toContain('${LoopUntil} $R2 >= ${TRIES}')
  expect(
    install.indexOf('!insertmacro WaitForExeUnlocked 240'),
  ).toBeGreaterThan(wait)
})

test('the paths it was handed reach the script', () => {
  expect(script()).toContain('OutFile "/tmp/out.exe"')
  expect(script()).toContain('File /r "/tmp/app\\*.*"')
  expect(script()).toContain('!define MUI_ICON "/tmp/icon.ico"')
})

// Both are conditions of the SignPath Foundation certificate the installer is
// signed with: the privacy policy on screen during installation, and an option
// to turn off what it describes. Neither is visible from the compiled installer
// without running it on Windows, so they are pinned here.
test('the privacy policy is shown before anything is asked or installed', () => {
  const text = script()
  expect(text).toContain(
    '!insertmacro MUI_PAGE_LICENSE "/tmp/privacy-notice.txt"',
  )
  expect(text.indexOf('MUI_PAGE_LICENSE')).toBeLessThan(
    text.indexOf('MUI_PAGE_COMPONENTS'),
  )
  expect(text.indexOf('MUI_PAGE_LICENSE')).toBeLessThan(
    text.indexOf('MUI_PAGE_INSTFILES'),
  )
})

// Checked by default is what the policy on the page before it describes; an
// unchecked default would make the policy wrong rather than cautious.
test('the usage-reporting box is offered and starts checked', () => {
  const text = script()
  expect(text).toContain('Section "Send anonymous usage reports" SecAnalytics')
  expect(text).not.toContain('SectionSetFlags')
  expect(text).not.toContain('Unselect')
})

// Clearing the box has to leave something the app can read, and ticking it has
// to take that away again — a reinstall is how a user changes their mind.
test('the box writes an opt-out file and clearing it removes one', () => {
  const text = script()
  expect(text).toContain(
    `Delete "$INSTDIR\\resources\\${ANALYTICS_OPT_OUT_FILE}"`,
  )
  expect(text).toContain(
    `FileOpen $0 "$INSTDIR\\resources\\${ANALYTICS_OPT_OUT_FILE}" w`,
  )
})

// electron-updater applies a background update by running this installer
// silently, where no page is shown and every section carries its default state.
// Acting on that state would switch reporting back on at every update for
// everyone who had turned it off — silently, which is the whole problem.
test('a silent update does not touch the choice the user made', () => {
  const choice = script().split('Section -AnalyticsChoice')[1]!
  expect(choice.indexOf('${IfNot} ${Silent}')).toBeGreaterThan(-1)
  expect(choice.indexOf('${IfNot} ${Silent}')).toBeLessThan(
    choice.indexOf('SectionIsSelected'),
  )
})

// A section's index constant does not exist until its section is declared, so
// the two hidden sections have to come after the one whose flag they read. The
// compiler says so (`pnpm check:nsis`), but only if the order is wrong here.
test('the hidden sections follow the checkbox they read', () => {
  const text = script()
  expect(text.indexOf('SecAnalytics\n')).toBeLessThan(
    text.indexOf('Section -AnalyticsChoice'),
  )
})

// The relaunch starts the app, and the app reads the opt-out file — so it has
// to be the last thing the installer does, not something racing the section
// that writes it.
test('the relaunch is the last section', () => {
  const text = script()
  expect(text.indexOf('Section -AnalyticsChoice')).toBeLessThan(
    text.indexOf('Section -Relaunch'),
  )
  expect(text.split('Section -Relaunch')[1]).toContain('--force-run')
})
