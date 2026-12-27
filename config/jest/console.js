const originalError = console.error
const originalWarn = console.warn
const originalLog = console.log
const originalInfo = console.info
const originalDebug = console.debug

// What got past the filters below, for consoleGate.js to fail the test on.
// It is printed as well, so the gate's failure sits under the usual location.
const printed = []
globalThis.takePrintedConsole = () => printed.splice(0)

function print(level, sink, args) {
  printed.push(`console.${level}: ${args.map(a => `${a}`).join(' ')}`)
  sink.call(console, ...args)
}

// Run-wide on purpose, because no one test is the cause and a spy in every
// suite that hits them would assert nothing about that suite:
//
// - React's act() warnings. About 120 suites, nearly all jbrowse-web's, render
//   a tree that MobX re-renders as data arrives; React's test mode asks for
//   every such update to sit inside act(), which an async model update cannot.
//   Running MobX's reactions inside act() (`configure({ reactionScheduler })`)
//   was tried on 2026-11-08: 284 suites failed and two never finished.
// - The GPU backend ladder's once-per-device diagnostics. jsdom has neither
//   WebGPU nor WebGL2, so every suite that mounts a display steps down to
//   Canvas2D and says so, and every suite that installs a fake or Dawn device
//   reports what it got.
// - Jest refusing an import made between two tests. A worker method imports its
//   code on first call, so a track still loading as its test ends can land
//   there, and the gate would charge the next test. Which suites hit it moves
//   with a promise more or less in the fetch path.
//
// Everything else a test prints is that test's to spy on and assert.
const actWarning = /not wrapped in act\(/
const importBetweenTests =
  /`require` a file outside of the scope of the test code/
const gpuLadder = [
  '[GPU] WebGPU not supported in this browser',
  '[GPU] WebGL2 unavailable, falling back to Canvas2D',
  '[GPU] WebGPU device ready',
]

// Contract reports never reach this: `contractGate.js` (setupFilesAfterEnv)
// wraps console.error after this file does and buffers them first.
console.error = (...args) => {
  const message = `${args[0]}`
  if (!actWarning.test(message) && !importBetweenTests.test(message)) {
    print('error', originalError, args)
  }
}

console.warn = (...args) => {
  const message = `${args[0]}`
  if (!gpuLadder.some(line => message.startsWith(line))) {
    print('warn', originalWarn, args)
  }
}

console.log = (...args) => {
  print('log', originalLog, args)
}
console.info = (...args) => {
  print('info', originalInfo, args)
}
console.debug = (...args) => {
  print('debug', originalDebug, args)
}
