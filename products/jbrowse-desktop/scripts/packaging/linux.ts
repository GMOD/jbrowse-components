import fs from 'fs'
import path from 'path'

import { JBROWSE_PROTOCOL } from '@jbrowse/core/util/jbrowseProtocol'

import {
  APPIMAGETOOL_SHA256,
  APPIMAGETOOL_VERSION,
  appimagetoolUrl,
} from './appimagetool.ts'
import { linuxArtifacts } from './artifacts.ts'
import { APP_NAME, ASSETS, DIST, PRODUCT_NAME, VERSION } from './config.ts'
import { packageApp } from './packager.ts'
import {
  SESSION_MIME_ICON_NAME,
  SESSION_MIME_TYPE,
  sessionMimeXml,
} from './sessionFileType.ts'
import {
  ensureDir,
  fileSizeMB,
  generateLatestYml,
  log,
  run,
  sha256Hex,
} from './utils.ts'

import type { Phase } from './config.ts'

export async function buildLinux({ phase }: { phase: Phase }) {
  log('Building Linux package...')

  const { dir: electronAppDir } = await packageApp('linux')

  if (phase === 'app') {
    log(`Unpacked app at: ${electronAppDir}`)
    return electronAppDir
  }

  const { appImage: appImageName, manifest } = linuxArtifacts({
    appName: APP_NAME,
    version: VERSION,
  })
  const appImagePath = path.join(DIST, appImageName)

  // the packaged tree becomes the AppDir; nothing reads it after this
  const appDir = path.join(DIST, `${APP_NAME}.AppDir`)
  fs.rmSync(appDir, { recursive: true, force: true })
  fs.renameSync(electronAppDir, appDir)

  // Rename executable for wrapper script
  const execPath = path.join(appDir, APP_NAME)
  if (fs.existsSync(execPath)) {
    fs.renameSync(execPath, path.join(appDir, `${APP_NAME}.bin`))
  }

  // Create AppRun with --no-sandbox fix. electron-updater runs the new
  // AppImage with APPIMAGE_EXIT_AFTER_INSTALL when the app quits with an update
  // pending and waits for it to exit; starting the app there reopened JBrowse
  // after the user had quit it
  fs.writeFileSync(
    path.join(appDir, 'AppRun'),
    `#!/bin/bash
[ -n "$APPIMAGE_EXIT_AFTER_INSTALL" ] && exit 0
HERE="$(dirname "$(readlink -f "\${0}")")"
exec "\${HERE}/${APP_NAME}.bin" --no-sandbox "$@"
`,
  )
  fs.chmodSync(path.join(appDir, 'AppRun'), 0o755)

  // Create .desktop file. StartupWMClass matches the WM_CLASS the desktopName
  // in packager.ts gives the window, which is what lets a dock tie the window
  // to this entry even when an integrator renames the file
  fs.writeFileSync(
    path.join(appDir, `${APP_NAME}.desktop`),
    `[Desktop Entry]
Name=${PRODUCT_NAME}
Exec=AppRun %U
Terminal=false
Type=Application
Icon=${APP_NAME}
StartupWMClass=${APP_NAME}
Categories=Science;Biology;
MimeType=${SESSION_MIME_TYPE};x-scheme-handler/${JBROWSE_PROTOCOL};
`,
  )

  // Define the type the MimeType line above claims. Saying we handle
  // application/x-jbrowse does not say which files are of that type, and until
  // this existed nothing did — no glob, so no session ever matched and the
  // declaration could not fire however thoroughly the AppImage was integrated.
  const mimeDir = path.join(appDir, 'usr/share/mime/packages')
  ensureDir(mimeDir)
  fs.writeFileSync(
    path.join(mimeDir, `${APP_NAME}.xml`),
    sessionMimeXml(PRODUCT_NAME),
  )

  // Handle icons
  const iconDir = path.join(appDir, 'usr/share/icons/hicolor/256x256/apps')
  ensureDir(iconDir)

  const pngIcon = path.join(ASSETS, 'icon.png')
  if (!fs.existsSync(pngIcon)) {
    throw new Error(`App icon not found: ${pngIcon}`)
  }
  fs.copyFileSync(pngIcon, path.join(iconDir, `${APP_NAME}.png`))
  fs.copyFileSync(pngIcon, path.join(appDir, `${APP_NAME}.png`))
  fs.copyFileSync(pngIcon, path.join(appDir, '.DirIcon'))

  // The same icon again, for the file type rather than the application. A
  // mimetypes-context icon named after the media type with its slash dashed is
  // how freedesktop looks one up, so the name is the whole registration — and
  // the apps-context copy above will not do, because that context is only
  // consulted for applications.
  const mimeIconDir = path.join(
    appDir,
    'usr/share/icons/hicolor/256x256/mimetypes',
  )
  ensureDir(mimeIconDir)
  fs.copyFileSync(
    pngIcon,
    path.join(mimeIconDir, `${SESSION_MIME_ICON_NAME}.png`),
  )

  const appimagetool = path.join(DIST, '.tools', 'appimagetool')
  ensureDir(path.dirname(appimagetool))
  log(`Downloading appimagetool ${APPIMAGETOOL_VERSION}...`)
  run(`curl -fsSL -o "${appimagetool}" "${appimagetoolUrl()}"`)
  // Checked, not assumed. This binary is fetched over the network in the middle
  // of a release and then runs on the artifact users download, so "the URL
  // returned 200" is not enough to go on.
  const digest = sha256Hex(appimagetool)
  if (digest !== APPIMAGETOOL_SHA256) {
    throw new Error(
      `appimagetool ${APPIMAGETOOL_VERSION} has sha256 ${digest}, expected ${APPIMAGETOOL_SHA256}. Refusing to build a release with it.`,
    )
  }
  fs.chmodSync(appimagetool, 0o755)

  log('Creating AppImage...')
  run(`"${appimagetool}" --no-appstream "${appDir}" "${appImagePath}"`, {
    env: { ...process.env, ARCH: 'x86_64' },
  })

  fs.rmSync(appDir, { recursive: true })

  fs.writeFileSync(path.join(DIST, manifest), generateLatestYml([appImageName]))

  log(`Created: ${appImageName} (${fileSizeMB(appImagePath)})`)
  log(`Created: ${manifest}`)

  return appImagePath
}
