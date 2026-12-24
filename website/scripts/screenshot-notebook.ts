// The `mode: 'notebook'` capture: a doc page's own python fence, run in a real
// kernel under JupyterLab, with the reader's earlier state (`setup`) in a cell
// above it. The fence is read from the page at capture time, so the figure is
// what that code draws (notebook-figure-keys.ts says how check-specs holds the
// page to it).
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'

import { waitForSession } from '@jbrowse/browser-test-utils'

import { optimizePng } from './image-pipeline.ts'
import { notebookFence } from './notebook-figure-keys.ts'
import { assertRenderSettled } from './screenshot-asserts.ts'
import { tempPath } from './screenshot-options.ts'
import { waitForSpecFrame } from './screenshot-ready.ts'

import type { NotebookSpec } from './screenshot-specs.ts'
import type { Page } from 'puppeteer'

function run(command: string, args: string[], cwd?: string) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, { cwd, stdio: 'inherit' })
    child.on('error', reject)
    child.on('exit', code => {
      if (code === 0) {
        resolve()
      } else {
        reject(new Error(`${command} ${args.join(' ')} exited ${code}`))
      }
    })
  })
}

// One venv per requirement list, kept between runs: building one installs
// scanpy and JupyterLab, minutes the second run should not pay again.
export async function notebookVenv(requirements: string[]) {
  const id = createHash('sha256')
    .update(JSON.stringify(requirements))
    .digest('hex')
    .slice(0, 12)
  const dir = path.join(os.homedir(), '.cache', 'jbrowse-notebook-figures', id)
  const python = path.join(dir, 'bin', 'python')
  if (!fs.existsSync(path.join(dir, 'installed'))) {
    await run('python3', ['-m', 'venv', dir])
    await run(python, ['-m', 'pip', 'install', '--quiet', ...requirements])
    fs.writeFileSync(path.join(dir, 'installed'), '')
  }
  return python
}

function freePort() {
  return new Promise<number>((resolve, reject) => {
    const server = net.createServer()
    server.on('error', reject)
    server.listen(0, () => {
      const address = server.address()
      server.close(() => {
        if (address && typeof address === 'object') {
          resolve(address.port)
        } else {
          reject(new Error('no free port'))
        }
      })
    })
  })
}

function codeCell(source: string) {
  return {
    cell_type: 'code',
    execution_count: null,
    metadata: {},
    outputs: [],
    source,
  }
}

function writeNotebook(dir: string, spec: NotebookSpec) {
  fs.writeFileSync(
    path.join(dir, 'figure.ipynb'),
    JSON.stringify({
      nbformat: 4,
      nbformat_minor: 5,
      metadata: {
        kernelspec: {
          name: 'python3',
          display_name: 'Python 3',
          language: 'python',
        },
      },
      cells: [
        codeCell(spec.setup),
        codeCell(notebookFence(spec.doc, spec.heading)),
      ],
    }),
  )
}

async function startLab(python: string, dir: string, port: number) {
  const lab = spawn(
    python,
    [
      '-m',
      'jupyterlab',
      '--no-browser',
      `--port=${port}`,
      '--IdentityProvider.token=',
      '--ServerApp.password=',
      '--expose-app-in-browser',
      '--LabApp.news_url=',
      `--ServerApp.root_dir=${dir}`,
    ],
    { cwd: dir, stdio: 'ignore' },
  )
  for (let i = 0; i < 120; i++) {
    const up = await fetch(`http://localhost:${port}/lab`).then(
      res => res.ok,
      () => false,
    )
    if (up) {
      return lab
    }
    await new Promise(r => setTimeout(r, 500))
  }
  lab.kill()
  throw new Error('JupyterLab did not answer within a minute')
}

const FIGURE_CELL = '.jp-CodeCell:nth-of-type(2)'

// The data-URI of every image the figure cell's output holds, which is what a
// matplotlib redraw replaces.
function outputImages(page: Page) {
  return page.$$eval(`${FIGURE_CELL} .jp-OutputArea-output img`, imgs =>
    imgs.map(img => img.getAttribute('src') ?? ''),
  )
}

// A click the output does not answer is a click on nothing, so it fails rather
// than shooting the frame from before it. Every cell has finished before the
// click, so a changed image is the click's answer and not the first plot.
async function clickAndWaitForAnswer(
  page: Page,
  spec: NotebookSpec,
  click: { x: number; y: number },
) {
  const output = await page.$(`${FIGURE_CELL} .jp-OutputArea-output`)
  const box = await output?.boundingBox()
  if (!box) {
    throw new Error(`${spec.name}: the figure cell has no output to click`)
  }
  await page.waitForFunction(
    selector =>
      document.querySelector(selector) &&
      [...document.querySelectorAll('.jp-InputPrompt')].every(
        prompt => !prompt.textContent.includes('*'),
      ),
    { timeout: 300000 },
    `${FIGURE_CELL} .jp-OutputArea-output img`,
  )
  const before = (await outputImages(page)).join(',')
  await page.mouse.click(box.x + click.x, box.y + click.y)
  await page.waitForFunction(
    (selector, prior) =>
      [...document.querySelectorAll(selector)]
        .map(img => img.getAttribute('src') ?? '')
        .join(',') !== prior,
    { timeout: 60000 },
    `${FIGURE_CELL} .jp-OutputArea-output img`,
    before,
  )
  await page.evaluate(() => {
    const close =
      document.querySelector<HTMLElement>('[data-testid="drawer-close"]') ??
      document.querySelector<HTMLElement>('[data-testid="drawer-minimize"]')
        ?.nextElementSibling
    if (close instanceof HTMLElement) {
      close.click()
    }
  })
  await waitForSpecFrame(page, spec)
}

export async function captureNotebookToTemp(
  page: Page,
  spec: NotebookSpec,
  suffix = '',
) {
  const python = await notebookVenv(spec.requirements)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jb-notebook-'))
  writeNotebook(dir, spec)
  const port = await freePort()
  const lab = await startLab(python, dir, port)
  try {
    await page.goto(`http://localhost:${port}/lab/tree/figure.ipynb`, {
      waitUntil: 'networkidle2',
      timeout: 120000,
    })
    await page.waitForFunction(
      () => 'jupyterapp' in window && document.querySelector('.jp-Notebook'),
      { timeout: 120000 },
    )
    await page.evaluate(() =>
      (
        window as unknown as {
          jupyterapp: { commands: { execute: (id: string) => unknown } }
        }
      ).jupyterapp.commands.execute('notebook:run-all-cells'),
    )
    await waitForSession(page, {
      minViews: 1,
      timeout: spec.readyTimeout ?? 300000,
    })
    await waitForSpecFrame(page, spec)
    if (spec.click) {
      await clickAndWaitForAnswer(page, spec, spec.click)
    }
    if (!spec.allowUnsettled) {
      await assertRenderSettled(page, spec)
    }
    const renderPath = tempPath('jb-final', spec.name, suffix)
    const output = await page.$(`${FIGURE_CELL} .jp-OutputArea-output`)
    if (!output) {
      throw new Error(`${spec.name}: the figure cell drew no output`)
    }
    await output.screenshot({ path: renderPath })
    optimizePng(renderPath)
    return renderPath
  } finally {
    lab.kill()
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
