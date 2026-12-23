export interface TutorialFence {
  /** File name the runner writes it under, `<line>.sh` or `<line>.py`. */
  id: string
  /** 1-based line of the opening fence. */
  line: number
  code: string
  /** The `text output` fence directly under it, which says what it prints. */
  output: string | undefined
}

const EXTENSIONS: Record<string, string> = {
  bash: 'sh',
  python: 'py',
}

/**
 * The bash and python fences of a tutorial's body. The generated install block
 * is tutorial-tools-env.ts's to check, and "Reproduce it end to end" is
 * run-tutorial-builds.ts's.
 */
export function runnableFences(markdown: string) {
  const lines = markdown.split('\n')
  const fences: TutorialFence[] = []
  let generated = false
  let reproduce = false
  let previous: { fence: TutorialFence; end: number } | undefined
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    if (line.includes('BEGIN GENERATED')) {
      generated = true
    } else if (line.includes('END GENERATED')) {
      generated = false
    } else if (line.startsWith('## ')) {
      reproduce = line.startsWith('## Reproduce it end to end')
    }
    const info = /^```(\S+.*)$/.exec(line)?.[1]
    if (info) {
      const start = i
      while (++i < lines.length && lines[i] !== '```') {
        // to the closing fence
      }
      const code = `${lines.slice(start + 1, i).join('\n')}\n`
      const ext = EXTENSIONS[info.split(' ')[0]!]
      if (ext && !generated && !reproduce) {
        const fence = {
          id: `${start + 1}.${ext}`,
          line: start + 1,
          code,
          output: undefined,
        }
        fences.push(fence)
        previous = { fence, end: i }
      } else if (
        info === 'text output' &&
        previous &&
        lines.slice(previous.end + 1, start).every(l => l === '')
      ) {
        previous.fence.output = code
      }
    }
  }
  return fences
}
