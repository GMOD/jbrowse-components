#!/usr/bin/env node

/**
 * Electron packaging script for JBrowse Desktop
 *
 * Produces:
 * - Linux: AppImage + latest-linux.yml
 * - macOS: DMG + ZIP + latest-mac.yml (with code signing & notarization)
 * - Windows: NSIS EXE + latest.yml (signed through SignPath once release-signing is on)
 *
 * Auto-updates work via electron-updater reading latest*.yml from GitHub releases
 */
import fs from 'fs'
import path from 'path'

import { BUILD, DIST, VERSION, parsePackagingArgs } from './packaging/config.ts'
import { buildLinux } from './packaging/linux.ts'
import { buildMac } from './packaging/mac.ts'
import { ensureDir, fileSize, log } from './packaging/utils.ts'
import { buildWindows } from './packaging/windows.ts'

import type { Phase, Platform } from './packaging/config.ts'

function currentPlatform(): Platform {
  const p = process.platform
  return p === 'darwin' ? 'mac' : p === 'win32' ? 'win' : 'linux'
}

function printBanner(platforms: string[], phase: Phase) {
  const macSign = process.env.APPLE_ID ? 'enabled' : 'disabled (set APPLE_ID)'
  console.log(`JBrowse Desktop Packager v${VERSION}`)
  console.log(`Platforms: ${platforms.join(', ')}`)
  console.log(`Phase: ${phase}`)
  console.log(`macOS signing: ${macSign}`)
  console.log(
    `Windows signing: ${process.env.WINDOWS_RELEASE_SIGNED ? 'SignPath release-signing' : 'none in this phase (SignPath signs between phases in windows-desktop.yml)'}`,
  )
}

function printResults() {
  console.log(`
╔══════════════════════════════════════════════════════╗
║  Build Complete!                                     ║
╚══════════════════════════════════════════════════════╝`)

  const files = fs.readdirSync(DIST).filter(f => {
    const p = path.join(DIST, f)
    return fs.statSync(p).isFile() && !f.startsWith('.')
  })

  console.log('\nArtifacts:')
  for (const file of files.sort()) {
    const size = fileSize(path.join(DIST, file))
    const sizeMb =
      size > 1024 * 1024
        ? `${(size / 1024 / 1024).toFixed(1)} MB`
        : `${(size / 1024).toFixed(1)} KB`
    console.log(`  ${file.padEnd(50)} ${sizeMb}`)
  }
}

// The two phases that resume a Windows build part-way through a pair of
// signing requests. They read what is already in dist/, so they must not be the
// run that empties it.
function resumesAWindowsBuild(phase: Phase) {
  return phase === 'installer' || phase === 'finalize'
}

async function main() {
  const { platforms: selected, phase } = parsePackagingArgs()
  const platforms = selected.length > 0 ? selected : [currentPlatform()]
  printBanner(platforms, phase)

  if (resumesAWindowsBuild(phase)) {
    if (platforms.some(p => p !== 'win')) {
      console.error(`\n❌ --phase ${phase} is a Windows-only step`)
      process.exit(1)
    }
    if (!fs.existsSync(DIST)) {
      console.error(
        `\n❌ --phase ${phase} resumes a build that is not there: ${DIST} does not exist.`,
      )
      process.exit(1)
    }
  } else {
    log('Preparing dist directory...')
    fs.rmSync(DIST, { recursive: true, force: true })
    ensureDir(DIST)

    if (
      !fs.existsSync(BUILD) ||
      !fs.existsSync(path.join(BUILD, 'electron.js'))
    ) {
      console.error('\n❌ Build directory not found. Run `pnpm build` first.')
      process.exit(1)
    }
  }

  const builders: Record<string, (opts: { phase: Phase }) => Promise<unknown>> =
    { linux: buildLinux, mac: buildMac, win: buildWindows }

  const failures: string[] = []
  for (const platform of platforms) {
    try {
      await builders[platform]!({ phase })
    } catch (e) {
      const err = e instanceof Error ? e : new Error(String(e))
      console.error(`\n❌ Error building for ${platform}:`, err.message)
      if (process.env.DEBUG) {
        console.error(err.stack)
      }
      failures.push(platform)
    }
  }

  if (failures.length > 0) {
    printResults()
    process.exit(1)
  }

  printResults()
}

main().catch(err => {
  console.error('\n❌ Fatal error:', err)
  process.exit(1)
})
