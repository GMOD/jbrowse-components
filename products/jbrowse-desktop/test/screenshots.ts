import { ChildProcess, execFileSync } from 'child_process'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from 'fs'
import http from 'http'
import { tmpdir } from 'os'
import { dirname, join, resolve } from 'path'
import { fileURLToPath } from 'url'

import { By, Key, WebDriver, until } from 'selenium-webdriver'

import { clearAnnotations, drawAnnotations } from './annotations.ts'
import {
  APP_BINARY,
  REPO_ROOT,
  cleanupUI,
  clearInput,
  clickButton,
  createDriver,
  delay,
  clickMenuItem,
  findByText,
  flushBrowserLogs,
  hideAllWidgets,
  hideSnackbars,
  isHeadless,
  openMenu,
  openMenuItem,
  openVolvoxGenome,
  startChromedriver,
  startStaticServer,
  teardown,
  waitForAppReady,
  waitForSession,
  waitForStableSession,
  waitForStartScreen,
} from './harness.ts'
import { PROCEDURES, composeProcedure, optimizePng } from './procedures.ts'

const __dirname = dirname(fileURLToPath(import.meta.url))
const OUT_DIR = resolve(__dirname, '../../../website/static/img')
// Fixed, unlike e2e's, because the urls typed into the dialogs are in the
// figures. A second run on the machine fails to bind rather than sharing them.
const DATA_PORT = 9444
const BLAT_PORT = 9445
const ISPCR_PORT = 9446

// `--only <substring>[,<substring>]` still walks the whole flow but writes only
// the matching figures, so regenerating one image can't churn the others with
// re-encoded pixels (unlike the web generator, this harness has no
// content-stable gate). A comma list keeps a change that touches several
// figures — a shared dialog button, say — to one run.
const onlyIndex = process.argv.indexOf('--only')
const ONLY =
  onlyIndex === -1
    ? []
    : process.argv[onlyIndex + 1]!.split(',').map(s => s.trim())

// The figures in the order the flow captures them, which is what tells a run
// which of the selected figures is its *last* one — a substring can match
// several, so "every pattern has matched something" is not the same question.
// capture() rejects a name missing from this list, so the list can't silently
// drift out of step with the flow.
const FIGURES = [
  'desktop-cli-config.png',
  'desktop-quickstart.png',
  'desktop-landing.png',
  'desktop-global-plugins-steps.png',
  'desktop-open-genome-steps.png',
  'desktop-add-track-steps.png',
  'desktop-available-genomes.png',
  'desktop-available-genomes-steps.png',
  'desktop-ispcr.png',
  'desktop-ispcr-results.png',
  'desktop-blat-steps.png',
]

const selected = FIGURES.filter(name => ONLY.some(only => name.includes(only)))
const LAST_SELECTED = selected.at(-1)

let chromedriverProcess: ChildProcess | null = null
let dataServer: http.Server | null = null
let blatServer: http.Server | null = null
let ispcrServer: http.Server | null = null
let driver: WebDriver | null = null

// Every capture logs the size it is about to write, whether or not --only lets
// it write: the committed figures are 1400px wide and a run that silently
// captures a different width is the failure mode this harness keeps hitting, so
// the sizes need to be in the log next to the step that changed them.
async function logViewport(driver: WebDriver, name: string): Promise<void> {
  const size = await driver.executeScript<string>(`
    const body = document.body.getBoundingClientRect()
    return [
      'inner ' + window.innerWidth + 'x' + window.innerHeight,
      'outer ' + window.outerWidth + 'x' + window.outerHeight,
      'body ' + Math.round(body.width) + 'x' + Math.round(body.height),
      'dpr ' + window.devicePixelRatio,
      'screen ' + screen.width + 'x' + screen.height,
    ].join(', ')
  `)
  console.log(`  · ${name}: ${size}`)
}

// One teardown for the normal end, the early exit, and the fatal handler: each
// piece is skipped if it never started, so it is safe to call at any point.
async function shutdown(code: number): Promise<never> {
  console.log('\nCleaning up...')
  await teardown({
    driver,
    chromedriver: chromedriverProcess,
    servers: [dataServer, blatServer, ispcrServer],
  })
  console.log('Done.')
  process.exit(code)
}

// Write a finished figure, honoring --only. Shared by the plain captures and by
// the stacked procedure figures, so both obey the same selection rules and the
// same early exit.
async function commitFigure(
  name: string,
  png: Buffer,
  dir = OUT_DIR,
): Promise<void> {
  const out = resolve(dir, name)
  writeFileSync(out, png)
  console.log(`  ✓ wrote ${out}`)
  // Walking the rest of the flow with nothing left to write is a real risk,
  // not just wasted minutes: the app has died outright at the
  // available-genomes table, which would fail a run whose figures are all
  // already on disk.
  if (name === LAST_SELECTED) {
    console.log('\nEvery --only figure written, stopping early.')
    await shutdown(0)
  }
}

const wanted = (name: string) => ONLY.length === 0 || selected.includes(name)

async function capture(
  driver: WebDriver,
  name: string,
  dir = OUT_DIR,
  { ignoreOnly = false } = {},
): Promise<void> {
  if (!ignoreOnly && !FIGURES.includes(name)) {
    throw new Error(`${name} is missing from the FIGURES list`)
  }
  await logViewport(driver, name)
  if (!ignoreOnly && !wanted(name)) {
    console.log(`  ≈ skipped ${name} (--only ${ONLY.join(',')})`)
  } else {
    const png = await driver.takeScreenshot()
    await commitFigure(name, Buffer.from(png, 'base64'), dir)
  }
}

// Frames of the procedure figures, keyed by figure name, in step order. Each is
// captured at its own point in the flow (they are states of one real session),
// so the stack is only assembled once its last frame lands.
const FRAME_DIR = mkdtempSync(join(tmpdir(), 'jbrowse-desktop-steps-'))
const frames = new Map<string, string[]>()

// Capture one step of a procedure figure: draw that step's callouts over the
// live app, take the frame, and stack the figure once every step has one.
//
// The callouts come from the PROCEDURES table rather than from the flow code,
// so what a figure points at is authored in one readable place and an anchor
// that no longer resolves fails the run instead of parking a callout in the
// corner of a published image.
async function procedureFrame(
  driver: WebDriver,
  figure: string,
  index: number,
): Promise<void> {
  const procedure = PROCEDURES[figure]
  if (!procedure) {
    throw new Error(`${figure} is missing from PROCEDURES`)
  }
  const step = procedure.steps[index]
  if (!step) {
    throw new Error(`${figure} has no step ${index}`)
  }
  const at = `${index + 1}/${procedure.steps.length}`
  if (!wanted(figure)) {
    console.log(`  ≈ skipped ${figure} ${at} (--only ${ONLY.join(',')})`)
    return
  }
  console.log(`  · ${figure} ${at}: ${step.title}`)
  await drawAnnotations(driver, step.annotations)
  const png = await driver.takeScreenshot()
  await clearAnnotations(driver)
  const framePath = join(FRAME_DIR, `${figure}.${index}.png`)
  writeFileSync(framePath, Buffer.from(png, 'base64'))
  const captured = [...(frames.get(figure) ?? []), framePath]
  frames.set(figure, captured)
  if (captured.length === procedure.steps.length) {
    const stacked = join(FRAME_DIR, figure)
    composeProcedure(captured, stacked, procedure.direction)
    optimizePng(stacked)
    await commitFigure(figure, readFileSync(stacked))
  }
}

// Add stays disabled until the form has guessed an adapter for the file
async function clickAddTrackButton(driver: WebDriver): Promise<void> {
  const button = await driver.wait(
    until.elementLocated(By.css('[data-testid="addTrackButton"]:enabled')),
    20000,
  )
  await driver.executeScript('arguments[0].click();', button)
}

// Kill CSS transitions/animations so a capture can't land on a half-faded
// dialog or menu (the desktop harness, unlike the web generator, drives a live
// app with MUI Grow/Fade transitions running).
async function freezeAnimations(driver: WebDriver): Promise<void> {
  await driver.executeScript(`
    const s = document.createElement('style')
    s.textContent =
      '*,*::before,*::after{transition:none !important;animation:none !important;}'
    document.head.appendChild(s)
  `)
}

// MUI autofocuses the first focusable control in a dialog, and which one that is
// can vary run to run: this figure flipped by 374 pixels purely because the "Max
// product size" field carried a focus ring in one capture and not the next.
// Dropping focus before a dialog capture makes that deterministic. Only for
// figures where nothing has been typed — a caret in a field the reader is meant
// to see filled in is part of the picture.
async function blurActiveElement(driver: WebDriver): Promise<void> {
  await driver.executeScript(`document.activeElement?.blur()`)
}

// The query the BLAT dialog submits, which MOCK_BLAT_RESPONSE answers: hg19
// chr11:5,274,961-5,275,495, a stretch of HBG2. Its paralog HBG1 sits 5 kb
// away, so one view holds both hits and the reader can tell the query's own
// locus (no mismatches) from the copy that only scores well (ticks and an
// insertion). The results track carries this text as its SAM SEQ and the pileup
// compares it against the real reference base by base, so a query of the wrong
// length or bases renders as a wall of mismatches.
const SAMPLE_SEQ =
  'TCAAAATCTACTCCAGCCCAAATGTTTCAATTGTTCCTCACCCCTGGACATACTTTGCCCCCATCTGGAATTAAAGGATATAAGTTTGTAATGAAGCATTAGCAGCATTTTATATGTGTCCAGCTGATATAGGAATAGCCTTAGCAATGTATGTTTGGCCACCAAAGTTCCCCACTTTGACTGAGCCAATATATGCCTTCTGCCTGCATCTTTTTAATGACCATACTTGTCCTGCCTCCAGATAGATGTTTTAAAACGAATAACAAAAATAGGGGAAAGGTGAAAGTTCTTTCTACCGAAATCTAATAAAGAAAAGTCATTTTCCTCATTTCCACCTCTCTTTTCTCAAAGTCAAAGTTGTCCATCTAGATTTTCAGAGGCACTCCTTAGGCCCTAAAACATTGCCACTGGGTCTCAGCCCAGTTAGTCCTCTGCAGTTTCTTCACTCCCAACCCCAGTATCTTCAAACAGCTCACACCCTGCTGTGCTCAGATCAATACTCAGTTGTCTAAGTTGCCTCGAGACTAAAGGCAAC'

// Both hits with their genes above, the HBG1 hit on the left.
const BLAT_RESULT_LOC = 'chr11:5,269,700-5,275,800'

// Track menu of the first track in the view (hg19's RefSeq lane) -> Gene glyph
// -> Representative transcript. At the 205 bp the BLAT hit frames, "All
// transcripts" is four near-identical TP53 models with the same exon under the
// hit, so the reader compares the hit against a stack instead of against one
// gene. Menu rows go by testid: their labels also appear in the track label
// above, and a text match resolves to the first of those.
async function collapseGeneGlyph(driver: WebDriver): Promise<void> {
  const trackMenu = await driver.wait(
    until.elementLocated(By.css('[data-testid="track_menu_icon"]')),
    10000,
  )
  await driver.executeScript('arguments[0].click();', trackMenu)
  const submenu = await driver.wait(
    until.elementLocated(
      By.css('[data-testid="cascading-submenu-gene_glyph"]'),
    ),
    10000,
  )
  await driver.executeScript('arguments[0].click();', submenu)
  const option = await driver.wait(
    until.elementLocated(
      By.css('[data-testid="cascading-menuitem-representative_transcript"]'),
    ),
    10000,
  )
  await driver.executeScript('arguments[0].click();', option)
  await cleanupUI(driver)
  await waitForAppReady(driver) // the lane re-renders with one model per gene
}

// Reads the open dialog's text without going through findElements, whose 30s
// implicit wait makes "no dialog" cost 30 seconds to observe.
async function openDialogText(driver: WebDriver): Promise<string | null> {
  return driver.executeScript(`
    const d = document.querySelector('.MuiDialog-root')
    return d ? d.innerText : null
  `)
}

// Submit, then block until the query has actually settled rather than guessing
// with a delay. runQuery closes the dialog only on the success path (hits ->
// track -> navigate -> handleClose), so a still-open dialog whose Submit button
// has dropped back out of its 'Searching…' loading label means the query
// finished and did *not* produce a result — the reason is printed in the dialog,
// so read it out instead of leaving a later navigation wait to time out blank.
async function submitUcscQuery(driver: WebDriver): Promise<void> {
  const submit = await driver.wait(
    until.elementLocated(By.xpath("//button[contains(., 'Submit')]")),
    10000,
  )
  if (!(await submit.isEnabled())) {
    throw new Error(
      `Submit is disabled, dialog reads: ${await openDialogText(driver)}`,
    )
  }
  await driver.executeScript('arguments[0].click();', submit)
  await delay(500) // let the click's setLoading(true) render before polling

  const deadline = Date.now() + 60000
  while (Date.now() < deadline) {
    const text = await openDialogText(driver)
    if (text === null) {
      console.log('    DEBUG: query settled, dialog closed')
      return
    }
    if (!text.includes('Searching')) {
      throw new Error(`BLAT query did not produce a result: ${text}`)
    }
    await delay(300)
  }
  throw new Error('BLAT query still searching after 60s')
}

// A stand-in hgBlat. Public UCSC BLAT sits behind a Cloudflare CAPTCHA and
// needs an account apiKey, so a result figure can't be captured against it;
// pointing the dialog's "BLAT server URL" field here instead exercises the real
// request → parse → on-the-fly track → navigate path with only UCSC's server
// substituted. The rows are standalone blat's answer for SAMPLE_SEQ against
// hg19.2bit with the BLAT FAQ's web-matching settings (-stepSize=5
// -repMatch=2253 -minScore=20 -minIdentity=0), in hgBlat's output=json shape,
// the query renamed YourSeq as hgBlat names a headerless one.
const MOCK_BLAT_RESPONSE = JSON.stringify({
  track: 'blat',
  genome: 'hg19',
  fields: [
    'matches',
    'misMatches',
    'repMatches',
    'nCount',
    'qNumInsert',
    'qBaseInsert',
    'tNumInsert',
    'tBaseInsert',
    'strand',
    'qName',
    'qSize',
    'qStart',
    'qEnd',
    'tName',
    'tSize',
    'tStart',
    'tEnd',
    'blockCount',
    'blockSizes',
    'qStarts',
    'tStarts',
  ],
  blat: [
    // prettier-ignore
    [535, 0, 0, 0, 0, 0, 0, 0, '+', 'YourSeq', 535, 0, 535, 'chr11', 135006516, 5274960, 5275495, 1, '535', '0', '5274960'],
    // prettier-ignore
    [520, 11, 0, 0, 1, 4, 0, 0, '+', 'YourSeq', 535, 0, 535, 'chr11', 135006516, 5270040, 5270571, 2, '257,274', '0,261', '5270040,5270297'],
    // prettier-ignore
    [27, 0, 0, 0, 1, 13, 1, 5, '+', 'YourSeq', 535, 274, 314, 'chr2', 243199373, 18229005, 18229037, 2, '16,11', '274,303', '18229005,18229026'],
    // prettier-ignore
    [26, 1, 0, 0, 0, 0, 1, 9, '+', 'YourSeq', 535, 97, 124, 'chr7', 159138663, 7120656, 7120692, 2, '10,17', '97,107', '7120656,7120675'],
    // prettier-ignore
    [25, 0, 0, 0, 0, 0, 1, 11, '-', 'YourSeq', 535, 193, 218, 'chr5', 180915260, 68066556, 68066592, 2, '7,18', '317,324', '68066556,68066574'],
    // prettier-ignore
    [24, 0, 0, 0, 0, 0, 1, 10, '-', 'YourSeq', 535, 427, 451, 'chr9', 141213431, 72951475, 72951509, 2, '17,7', '84,101', '72951475,72951502'],
    // prettier-ignore
    [22, 0, 0, 0, 0, 0, 1, 1, '-', 'YourSeq', 535, 338, 360, 'chr8', 146364022, 107593668, 107593691, 2, '4,18', '175,179', '107593668,107593673'],
    // prettier-ignore
    [21, 1, 0, 0, 0, 0, 0, 0, '+', 'YourSeq', 535, 187, 209, 'chr2', 243199373, 145418850, 145418872, 1, '22', '187', '145418850'],
    // prettier-ignore
    [21, 1, 0, 0, 0, 0, 0, 0, '+', 'YourSeq', 535, 215, 237, 'chr1', 249250621, 57118314, 57118336, 1, '22', '215', '57118314'],
    // prettier-ignore
    [21, 1, 0, 0, 0, 0, 0, 0, '-', 'YourSeq', 535, 252, 274, 'chr15', 102531392, 94829565, 94829587, 1, '22', '261', '94829565'],
    // prettier-ignore
    [20, 0, 0, 0, 0, 0, 0, 0, '+', 'YourSeq', 535, 183, 203, 'chr13', 115169878, 61100535, 61100555, 1, '20', '183', '61100535'],
  ],
})

// A real primer pair for a real job: amplify TP53 exon 8 (hg19
// chr17:7,577,019-7,577,155, the codon 273/282 mutation hotspot) with ~40bp of
// flanking intron either side, which is what you order to Sanger-sequence the
// hotspot in a tumour sample. Both primers are the reference's own bases, with
// one deliberate exception — the 6th base of the forward primer does not match
// the template, standing in for a primer sitting over a SNP or carrying a design
// typo.
//
// That mismatch is at the 5' end on purpose. hgPcr's wp_perfect=15 requires 15
// perfect bases at the 3' end, which is the biology: a 3'-end mismatch stops
// extension and the product disappears, while a 5'-end one still amplifies. Put
// the same substitution at base 12 and UCSC returns nothing at all (verified).
const ISPCR_FWD = 'CCCTTAGTCTCCTCCACCGCTT'
const ISPCR_REV = 'TCCTTACTGCCTCTTGCTTCTC'

// A stand-in hgPcr, for the same reason as the BLAT one: UCSC's is CAPTCHA-gated,
// so a result figure can't be captured against it. The body is not invented — it
// is the response genome.ucsc.edu actually returned for the pair above, so the
// figure shows a real placement of real primers, and the shape stays honest down
// to the position being a link and the FASTA '>' arriving unescaped. UCSC
// lowercases the one base that did not match, which is its own way of saying the
// anneal was imperfect.
const MOCK_ISPCR_RESPONSE = `<HTML><BODY><PRE>
><A HREF="../cgi-bin/hgTracks?db=hg19&position=chr17:7576979-7577195&hgPcrResult=pack">chr17:7576979+7577195</A> 217bp ${ISPCR_FWD} ${ISPCR_REV}
CCCTTgGTCTCCTCCACCGCTTcttgtcctgcttgcttacctcgcttagt
gctccctgggggcagctcgtggtgaggctcccctttcttgcggagattct
cttcctctgtgcgccggtctctcccaggacaggcacaaacacgcacctca
aagctgttccgtcccagtagattaccactactcaggataggaaaaGAGAA
GCAAGAGGCAGTAAGGA
</PRE></BODY></HTML>`

// One stand-in server per UCSC CGI: same trivial handler, different body, since
// hgBlat answers JSON under a text/html content-type and hgPcr answers a page.
async function startMockServer(
  port: number,
  body: string,
): Promise<http.Server> {
  const server = http.createServer((_req, res) => {
    res.setHeader('Content-Type', 'text/html')
    res.end(body)
  })
  await new Promise<void>((done, fail) => {
    server.on('error', fail)
    server.listen(port, '127.0.0.1', () => {
      done()
    })
  })
  return server
}

// BLAT and in-silico PCR (blat plugin, a desktop core plugin) query UCSC by
// assembly, so demonstrate them on a real UCSC assembly: launch the seeded hg19
// favorite from the start screen, capture both Tools-menu dialogs in their
// default (collapsed) state — which fits the window and keeps hg19 prominent;
// the guide prose covers the "advanced settings" apiKey/CAPTCHA path the toggle
// reveals — then submit the BLAT one to get the result figure, and hand the run
// back a clean start screen for the remaining shots.
async function launchHg19(driver: WebDriver): Promise<void> {
  const hg19Link = await driver.wait(
    until.elementLocated(By.xpath("//a[contains(., 'hg19 (GRCh37)')]")),
    30000,
  )
  await driver.executeScript('arguments[0].click();', hg19Link)
  // the app bar (where the blat plugin's Tools items live) appears once the
  // session opens; the hg19 config is fetched from jbrowse.org, and the RefSeq
  // lane behind the dialogs has to have painted before anything is captured
  await driver.wait(
    until.elementLocated(By.css('[data-testid="app-bar"]')),
    30000,
  )
  await waitForAppReady(driver)
  await freezeAnimations(driver)
}

// Opens the forms and installs nothing, so the global list the rest of the flow
// boots with stays empty.
async function captureGlobalPluginsSteps(driver: WebDriver): Promise<void> {
  const figure = 'desktop-global-plugins-steps.png'
  console.log('Capturing global plugins dialogs...')
  await openMenu(driver, 'Tools')
  await findByText(driver, 'Global plugins...')
  await delay(500)
  await procedureFrame(driver, figure, 0)
  await clickMenuItem(driver, 'Global plugins...')
  await findByText(driver, 'Installed global plugins')
  await findByText(driver, 'MsaView')
  await delay(500)
  await procedureFrame(driver, figure, 1)
  await clickButton(driver, 'Add custom plugin')
  await clickButton(driver, 'More options')
  await findByText(driver, 'ESM build URL')
  await delay(500)
  await blurActiveElement(driver)
  await procedureFrame(driver, figure, 2)
  await cleanupUI(driver)
}

async function returnToStartScreen(driver: WebDriver): Promise<void> {
  console.log('Returning to start screen...')
  await openMenuItem(driver, 'File', 'Return to start screen')
  await waitForStartScreen(driver)
  await delay(1000)
}

// Points a dialog's UCSC server-url field (revealed by "Show advanced settings")
// at one of the stand-in servers. A clearInput that didn't take leaves the real
// UCSC url with the mock one appended, and the resulting failure reads as an
// unrelated network error, so the field is read back.
async function useMockServer(
  driver: WebDriver,
  urlLabel: string,
  mockUrl: string,
): Promise<void> {
  await clickButton(driver, 'Show advanced settings')
  const urlField = await driver.wait(
    until.elementLocated(
      By.xpath(`//label[contains(., '${urlLabel}')]/following::input[1]`),
    ),
    10000,
  )
  await clearInput(driver, urlField)
  await urlField.sendKeys(mockUrl)
  const typedUrl = await urlField.getAttribute('value')
  if (typedUrl !== mockUrl) {
    throw new Error(
      `${urlLabel} field reads "${typedUrl}", wanted "${mockUrl}"`,
    )
  }
}

// A query no longer moves the view on its own: it adds the track and lists the
// results, and the view goes where the reader clicks. So the result figures take
// that click, which is the flow a reader follows rather than a shortcut around it.
async function openFirstResult(
  driver: WebDriver,
  locPrefix: string,
): Promise<void> {
  const link = await driver.wait(
    until.elementLocated(
      By.xpath(
        `//a[starts-with(translate(normalize-space(.), ',', ''), '${locPrefix}')]`,
      ),
    ),
    20000,
  )
  await driver.executeScript('arguments[0].click();', link)
}

// Types a locus into the view's location box, as a reader widens or moves the
// view, and blocks until the view is there. visibleLocStrings reads
// `chr11:5,269,700..5,275,800` with its ends snapped to whole pixels, so the
// start is matched to within a few hundred bases.
async function typeLocation(driver: WebDriver, loc: string): Promise<void> {
  const searchInput = await driver.wait(
    until.elementLocated(By.css('input[placeholder="Search for location"]')),
    10000,
  )
  await clearInput(driver, searchInput)
  await searchInput.sendKeys(loc, Key.ENTER)
  const [refName, range] = loc.split(':') as [string, string]
  const start = Number(range.split('-')[0]!.replaceAll(',', ''))
  const startOf = (visible: string) =>
    Number(/:([\d,]+)\.\./.exec(visible)?.[1]?.replaceAll(',', ''))
  const arrived = (visible: string) =>
    visible.startsWith(`${refName}:`) &&
    Math.abs(startOf(visible) - start) < 300
  const moved = await waitForSession(driver, s => s.locStrings.some(arrived))
  if (!moved?.locStrings.some(arrived)) {
    throw new Error(
      `typing ${loc} left the view at ${moved?.locStrings.join('; ')}`,
    )
  }
}

// In-silico PCR gets its own hg19 visit: the result state has a track and a moved
// view, so the pristine dialog and the BLAT figures cannot share a session with
// it.
async function captureIsPcrFigures(driver: WebDriver): Promise<void> {
  console.log('Launching hg19 for in-silico PCR...')
  await launchHg19(driver)

  // the hgPcr primer-pair dialog, whose forward/reverse fields carry their own
  // example placeholders, captured before anything is typed into it
  console.log('Capturing In-silico PCR dialog...')
  await openMenuItem(driver, 'Tools', 'In-silico PCR')
  await findByText(driver, 'In-silico PCR (UCSC)')
  await delay(500)
  await blurActiveElement(driver)
  await capture(driver, 'desktop-ispcr.png')

  // Then the same dialog driven to a result. A product is a primer pair with an
  // insert between them, so the track is an alignments track in view-as-pairs
  // mode: the figure has to show the two footprints facing inward across the
  // amplicon, which is how a primer pair is drawn everywhere else a bench
  // scientist meets one.
  console.log('Capturing In-silico PCR results...')
  for (const [label, primer] of [
    ['Forward primer', ISPCR_FWD],
    ['Reverse primer', ISPCR_REV],
  ]) {
    const field = await driver.wait(
      until.elementLocated(
        By.xpath(`//label[contains(., '${label}')]/following::input[1]`),
      ),
      10000,
    )
    await field.click()
    await field.sendKeys(primer!)
  }
  await useMockServer(
    driver,
    'In-silico PCR server URL',
    `http://127.0.0.1:${ISPCR_PORT}/hgPcr`,
  )
  await submitUcscQuery(driver)

  // the query itself only produces a track and a list; the view has not moved
  const probe = await waitForSession(
    driver,
    s =>
      s.trackIds.some(id => id.startsWith('ispcr-')) &&
      s.widgetTypes.includes('UcscResultsWidget'),
  )
  if (!probe) {
    throw new Error(
      'no window.JBrowseSession — is the binary built from source?',
    )
  }
  console.log(`    DEBUG: session ${JSON.stringify(probe)}`)
  if (!probe.trackIds.some(id => id.startsWith('ispcr-'))) {
    throw new Error(
      `in-silico PCR added no track: ${probe.trackIds.join(', ')}`,
    )
  }
  await openFirstResult(driver, 'chr17:7576979')
  const navigated = await waitForSession(driver, s =>
    s.locStrings.some(loc => loc.includes('chr17')),
  )
  if (!navigated?.locStrings.some(loc => loc.includes('chr17'))) {
    throw new Error(
      `clicking the product left the view at ${navigated?.locStrings.join('; ')}`,
    )
  }
  await waitForAppReady(driver)
  await collapseGeneGlyph(driver)
  await waitForAppReady(driver)
  const settled = await waitForStableSession(driver)
  console.log(`    DEBUG: settled at ${settled?.locStrings.join('; ')}`)
  await capture(driver, 'desktop-ispcr-results.png')
  await flushBrowserLogs(driver)
  await returnToStartScreen(driver)
}

async function captureBlatDialogs(driver: WebDriver): Promise<void> {
  console.log('Launching hg19 for BLAT...')
  await launchHg19(driver)

  // Tools -> BLAT search: paste a sample sequence so the figure shows a query
  // being set up against hg19, capture that, then drive the same dialog to a
  // result — the two figures are two states of one visit, not two visits.
  console.log('Capturing BLAT search dialog...')
  await openMenuItem(driver, 'Tools', 'BLAT search')
  await findByText(driver, 'BLAT search (UCSC)')
  await delay(500)
  const blatSeqInput = await driver.wait(
    until.elementLocated(By.css('textarea:not([aria-hidden="true"])')),
    10000,
  )
  await blatSeqInput.click()
  await blatSeqInput.sendKeys(SAMPLE_SEQ)
  await delay(500)
  await procedureFrame(driver, 'desktop-blat-steps.png', 0)

  // The result of a search is a track plus a list, so capture the state after
  // submitting too, with the best hit opened from that list. Submitted against
  // the stand-in server (see MOCK_BLAT_RESPONSE) via the url field under
  // advanced settings.
  console.log('Capturing BLAT results...')
  await useMockServer(
    driver,
    'BLAT server URL',
    `http://127.0.0.1:${BLAT_PORT}/hgBlat`,
  )
  await submitUcscQuery(driver)

  // What the query is supposed to have produced, asked of the model rather than
  // of rendered text: the hits as a track and the hit list in the drawer, neither
  // of which the DOM answers. The view is not part of it — a query does not move
  // the view any more, the click below does.
  const probe = await waitForSession(
    driver,
    s =>
      s.trackIds.some(id => id.startsWith('blat-')) &&
      s.widgetTypes.includes('UcscResultsWidget'),
  )
  if (!probe) {
    throw new Error(
      'no window.JBrowseSession — is the binary built from source?',
    )
  }
  console.log(`    DEBUG: session ${JSON.stringify(probe)}`)
  if (!probe.trackIds.some(id => id.startsWith('blat-'))) {
    throw new Error(`BLAT added no track: ${probe.trackIds.join(', ')}`)
  }
  if (!probe.widgetTypes.includes('UcscResultsWidget')) {
    throw new Error(`BLAT opened no results widget: ${probe.widgetTypes}`)
  }
  await openFirstResult(driver, 'chr11:5274961')
  const navigated = await waitForSession(driver, s =>
    s.locStrings.some(loc => loc.includes('chr11')),
  )
  if (!navigated?.locStrings.some(loc => loc.includes('chr11'))) {
    throw new Error(
      `clicking the hit left the view at ${navigated?.locStrings.join('; ')}`,
    )
  }
  await waitForAppReady(driver) // the new track fetches and paints
  // the reader widens from the best hit to take in the paralog's hit too
  await typeLocation(driver, BLAT_RESULT_LOC)
  await blurActiveElement(driver)
  await waitForAppReady(driver)
  await collapseGeneGlyph(driver)
  await waitForAppReady(driver)
  // last, because collapsing the glyph is itself a height change: the span has
  // to be done moving at the moment the frame is taken, not before the edits
  // that move it
  const settled = await waitForStableSession(driver)
  console.log(`    DEBUG: settled at ${settled?.locStrings.join('; ')}`)
  await procedureFrame(driver, 'desktop-blat-steps.png', 1)
  // the query's own console output (runQuery logs its failures) is otherwise
  // only flushed by the fatal handler, so a run that captured a wrong-looking
  // figure without throwing left no trace of what the renderer saw
  await flushBrowserLogs(driver)
  await returnToStartScreen(driver)
}

// Opening a genome hangs some fraction of the time: the assembly sits at
// `initialized: false` with no error and the import form reads "Loading"
// forever (see agent-docs/reference/DRIVING_THE_APP.md). openVolvoxGenome
// gates on the assembly manager and says exactly that, which is what lets the
// flow start the session over instead of losing every figure downstream of it
// to an app-level race.
async function openVolvoxWithRetry(
  driver: WebDriver,
  url: string,
): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      await openVolvoxGenome(driver, url)
      return
    } catch (e) {
      if (attempt >= 3) {
        throw e
      }
      console.warn(`  WARN: volvox open attempt ${attempt} failed: ${e}`)
      await cleanupUI(driver)
      await openMenuItem(driver, 'File', 'Return to start screen')
      await waitForStartScreen(driver)
      await delay(1000)
      await freezeAnimations(driver)
    }
  }
}

// The Desktop guide's own commands, run for real against the bundled
// volvox files, so the figure opens whatever the CLI actually writes rather than
// a config shape hand-copied into the docs. `--load copy` is what makes the
// output folder self-contained (the portability the tutorial is about), and
// set-default-session is what gives it a view to open on: without one the app
// lands on the empty "Select a view to launch" chooser.
function buildCliConfig(): string {
  const cliEntry = resolve(REPO_ROOT, 'products/jbrowse-cli/dist/bin.js')
  if (!existsSync(cliEntry)) {
    throw new Error(
      `@jbrowse/cli is not built (${cliEntry} missing). Run: pnpm --filter @jbrowse/cli build`,
    )
  }
  const workdir = mkdtempSync(join(tmpdir(), 'jbrowse-cli-config-'))
  const out = join(workdir, 'myproject')
  const volvox = resolve(REPO_ROOT, 'test_data/volvox')
  // Every command takes the same --out, which is the tutorial's whole shape: the
  // first writes myproject/config.json and the rest edit it in place.
  const cli = (...args: string[]) => {
    execFileSync('node', [cliEntry, ...args, '--out', out], { stdio: 'pipe' })
  }
  const load = ['--load', 'copy']
  cli('add-assembly', join(volvox, 'volvox.fa'), '--name', 'volvox', ...load)
  cli(
    'add-track',
    join(volvox, 'volvox-sorted.bam'),
    ...load,
    '--name',
    'My reads',
  )
  cli(
    'add-track',
    join(volvox, 'volvox.filtered.vcf.gz'),
    ...load,
    '--name',
    'My variants',
  )
  cli(
    'add-track',
    join(volvox, 'volvox.sort.gff3.gz'),
    ...load,
    '--name',
    'My genes',
  )
  cli('text-index')

  // Track ids are read back out of the config the CLI just wrote (it derives
  // them from the filenames) rather than assumed here. The session opens the
  // first two, reads and variants, as the page's session.json does.
  const config = resolve(out, 'config.json')
  const trackIds = (
    JSON.parse(readFileSync(config, 'utf8')) as {
      tracks: { trackId: string }[]
    }
  ).tracks.map(track => track.trackId)
  const session = join(workdir, 'session.json')
  writeFileSync(
    session,
    JSON.stringify({
      name: 'myproject',
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'volvox',
          loc: 'ctgA:1-20,000',
          tracks: trackIds.slice(0, 2),
        },
      ],
    }),
  )
  cli('set-default-session', '--session', session)
  return config
}

// The desktop quick start's sample files under the names its zip gives them, as
// the tracks a drop on the view adds: each named for its file.
function buildQuickstartConfig(): string {
  const dir = mkdtempSync(join(tmpdir(), 'jbrowse-quickstart-'))
  const volvox = resolve(REPO_ROOT, 'test_data/volvox')
  const files: [string, string][] = [
    [join(volvox, 'volvox.fa'), 'genome.fa'],
    [join(volvox, 'volvox.fa.fai'), 'genome.fa.fai'],
    [
      resolve(REPO_ROOT, 'test_data/volvox_quickstart/genes.gff3'),
      'genes.gff3',
    ],
    [join(volvox, 'volvox-sorted.bam'), 'reads.bam'],
    [join(volvox, 'volvox-sorted.bam.bai'), 'reads.bam.bai'],
    [join(volvox, 'volvox.filtered.vcf'), 'variants.vcf'],
  ]
  for (const [from, to] of files) {
    copyFileSync(from, join(dir, to))
  }
  const tracks = ['genes.gff3', 'reads.bam', 'variants.vcf']
  const config = join(dir, 'config.json')
  writeFileSync(
    config,
    JSON.stringify({
      assemblies: [{ name: 'volvox', uri: 'genome.fa' }],
      tracks: tracks.map(name => ({
        trackId: name,
        name,
        uri: name,
        assemblyNames: ['volvox'],
      })),
      defaultSession: {
        name: 'volvox',
        views: [
          {
            type: 'LinearGenomeView',
            assembly: 'volvox',
            loc: 'ctgA:1-20,000',
            tracks,
          },
        ],
      },
    }),
  )
  return config
}

// The Desktop guide's `jbrowse-desktop myproject/config.json` route. A *local*
// config is otherwise only reachable through the native file picker, which
// selenium cannot drive, so the app is launched with the path in argv instead of
// faking the open in the renderer. That means its own app instance, which is why
// this runs before the rest of the flow rather than in the middle of it.
async function captureConfigFigure(
  name: string,
  config: string,
  trackCount: number,
): Promise<void> {
  console.log(`Launching Electron app with ${config} as its argument...`)
  driver = await createDriver({ launchFile: config })

  const probe = await waitForSession(
    driver,
    s => s.trackIds.length === trackCount,
    60000,
  )
  if (probe?.trackIds.length !== trackCount) {
    throw new Error(
      `config.json opened without its ${trackCount} tracks: ${JSON.stringify(probe)}`,
    )
  }
  await waitForAppReady(driver)
  await waitForStableSession(driver)
  await freezeAnimations(driver)
  await capture(driver, name)

  await driver.quit()
  driver = null
}

async function main(): Promise<void> {
  console.log(`Running in ${isHeadless ? 'headless' : 'headed'} mode`)
  console.log(`App binary: ${APP_BINARY}`)
  if (ONLY.length > 0) {
    // a typo would otherwise drive the entire flow and write nothing
    if (selected.length === 0) {
      console.error(`ERROR: --only ${ONLY.join(',')} matches no figure`)
      console.error(`Known figures: ${FIGURES.join(', ')}`)
      process.exit(1)
    }
    console.log(`Writing ${selected.join(', ')}`)
  }

  if (!existsSync(APP_BINARY)) {
    console.error(`ERROR: App binary not found at ${APP_BINARY}`)
    console.error('Build it first with: pnpm package:linux:no-installer')
    process.exit(1)
  }
  if (!existsSync(OUT_DIR)) {
    mkdirSync(OUT_DIR, { recursive: true })
  }

  console.log(`Serving ${REPO_ROOT} on http://localhost:${DATA_PORT}...`)
  dataServer = await startStaticServer(REPO_ROOT, DATA_PORT)

  console.log(`Serving stand-in hgBlat on http://127.0.0.1:${BLAT_PORT}...`)
  blatServer = await startMockServer(BLAT_PORT, MOCK_BLAT_RESPONSE)

  console.log(`Serving stand-in hgPcr on http://127.0.0.1:${ISPCR_PORT}...`)
  ispcrServer = await startMockServer(ISPCR_PORT, MOCK_ISPCR_RESPONSE)

  console.log('Starting ChromeDriver...')
  chromedriverProcess = await startChromedriver()

  // A CLI-built config.json opened straight from disk. Skipped when --only
  // selects only later figures: it builds a config and runs an extra app
  // instance, neither of which any other figure needs.
  if (ONLY.length === 0 || selected.includes('desktop-cli-config.png')) {
    await captureConfigFigure('desktop-cli-config.png', buildCliConfig(), 2)
  }
  if (ONLY.length === 0 || selected.includes('desktop-quickstart.png')) {
    await captureConfigFigure(
      'desktop-quickstart.png',
      buildQuickstartConfig(),
      3,
    )
  }

  console.log('Launching Electron app...')
  driver = await createDriver()

  // Start screen. Both procedures that begin here take their first frame from
  // it, each pointing at the button its own path starts with.
  console.log('Capturing start screen...')
  await waitForStartScreen(driver)
  await delay(1500) // let panels settle
  await freezeAnimations(driver)
  await capture(driver, 'desktop-landing.png')
  await procedureFrame(driver, 'desktop-open-genome-steps.png', 0)
  await procedureFrame(driver, 'desktop-available-genomes-steps.png', 0)
  await captureGlobalPluginsSteps(driver)

  // "Open your own genome" dialog (custom genome from files/URLs)
  console.log('Capturing open-genome dialog...')
  await clickButton(driver, 'Open your own genome')
  await driver.wait(
    until.elementLocated(By.css('[data-testid="file-drop-zone"]')),
    30000,
  )
  await delay(1000)
  await blurActiveElement(driver)
  await procedureFrame(driver, 'desktop-open-genome-steps.png', 1)
  await cleanupUI(driver)

  // Opens the volvox genome the rest of this flow needs: the add-track
  // procedure has to have something to add a track to. The 2bit is the
  // shortest path to a painted view.
  console.log('Opening volvox genome...')
  await openVolvoxWithRetry(
    driver,
    `http://127.0.0.1:${DATA_PORT}/test_data/volvox/volvox.2bit`,
  )
  await waitForAppReady(driver)
  await freezeAnimations(driver)
  await waitForStableSession(driver)

  // Add the bundled volvox GFF3 genes track over http, one frame per step of
  // the add-a-track procedure: the menu item, the filled-in form, and the track
  // it produces. An hg38 demo with NCBI RefSeq + ClinVar is not viable here:
  // the harness serves only local test_data and the repo has no hg38 FASTA, and
  // those tracks need remote fetches that are unreliable/blocked in headless
  // Electron.
  console.log('Adding volvox GFF3 genes track...')
  await openMenu(driver, 'File')
  await procedureFrame(driver, 'desktop-add-track-steps.png', 0)
  await clickMenuItem(driver, 'Open track...')
  await findByText(driver, 'Add a track')
  await delay(1000)
  // The Main-file FileSelector defaults to URL mode (no location yet), so the
  // urlInput is already present; the index url auto-infers as <main>.tbi.
  const trackUrlInput = await driver.wait(
    until.elementLocated(By.css('[data-testid="urlInput"]')),
    10000,
  )
  await trackUrlInput.sendKeys(
    `http://127.0.0.1:${DATA_PORT}/test_data/volvox/volvox.sort.gff3.gz`,
  )
  await delay(500)
  await procedureFrame(driver, 'desktop-add-track-steps.png', 1)
  await clickAddTrackButton(driver) // shows track + closes widget
  await waitForAppReady(driver) // the GFF3 track fetches and paints
  // Adding a GFF3 also kicks off name indexing, which raises a progress toast.
  // The subject here is the track, so the toast and any open drawer, which
  // narrows the view, go before the frame is taken and the view is left to
  // settle at its full width.
  await hideAllWidgets(driver)
  await hideSnackbars(driver)
  await waitForAppReady(driver)
  await waitForStableSession(driver)
  await procedureFrame(driver, 'desktop-add-track-steps.png', 2)

  // Everything above runs on bundled data, and everything below needs the
  // network. That is the order for a reason: a genome opened after the hg19
  // visits used to hang at "Loading" in its import form, i.e. the assembly load
  // of a NEW session never resolved once one of those sessions had been torn
  // down by "Return to start screen" (roughly one run in three, and the frames
  // it cost were the local ones that had nothing to do with hg19). Whatever
  // that is, it does not run backwards, so the local figures are taken first
  // and the remote ones last.
  console.log('Returning to start screen...')
  await openMenuItem(driver, 'File', 'Return to start screen')
  await waitForStartScreen(driver)
  await delay(1000)
  await freezeAnimations(driver)

  // "Available genomes" dialog (searchable table of public assemblies, fetched
  // from jbrowse.org/hubs — wait for real rows, not the skeleton loader)
  console.log('Capturing available-genomes dialog...')
  await clickButton(driver, 'Browse hosted genomes')
  await findByText(driver, 'Available genomes')
  await driver.wait(until.elementLocated(By.css('table tbody tr')), 30000)
  await waitForAppReady(driver)
  await blurActiveElement(driver)
  await capture(driver, 'desktop-available-genomes.png')
  await procedureFrame(driver, 'desktop-available-genomes-steps.png', 1)

  // ...and what that table's launch link produces, which is the third frame of
  // the procedure. The FIRST launch link in the table, because that is the one
  // the frame above puts its callout on (a `text` anchor takes the first of
  // several equal matches), so the two frames cannot disagree about which row
  // this is. It launches through jbrowse.org/ucsc/<id>/config.json, the same
  // path the hg19 favorite below takes.
  console.log('Launching the top genome from the table...')
  const launchLink = await driver.wait(
    until.elementLocated(By.xpath("//table//a[normalize-space(.)='launch']")),
    30000,
  )
  await driver.executeScript('arguments[0].click();', launchLink)
  await waitForAppReady(driver)
  await freezeAnimations(driver)
  await hideSnackbars(driver)
  await waitForStableSession(driver)
  await procedureFrame(driver, 'desktop-available-genomes-steps.png', 2)
  await returnToStartScreen(driver)
  await freezeAnimations(driver)

  // BLAT / in-silico PCR dialogs on hg19, then back to the start screen
  await captureIsPcrFigures(driver)
  await captureBlatDialogs(driver)

  const unfinished = [...Object.entries(PROCEDURES)]
    .filter(([name]) => wanted(name))
    .filter(([name, p]) => (frames.get(name)?.length ?? 0) !== p.steps.length)
    .map(([name]) => name)
  if (unfinished.length > 0) {
    throw new Error(
      `procedure figures never completed: ${unfinished.join(', ')}`,
    )
  }

  await shutdown(0)
}

main().catch(async e => {
  console.error('Fatal error:', e)
  if (driver) {
    try {
      await flushBrowserLogs(driver)
    } catch (err) {
      console.warn('WARN: could not flush browser logs:', err)
    }
    try {
      // the whole point of this one is diagnosing the failure, so --only can't
      // be allowed to skip it
      await capture(driver, 'desktop-debug-failure.png', tmpdir(), {
        ignoreOnly: true,
      })
    } catch (err) {
      console.warn('WARN: could not capture debug screenshot:', err)
    }
  }
  await shutdown(1)
})
