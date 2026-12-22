// Splitting a documented shell snippet into the invocations it runs, for
// `check-script-commands`.
//
// Split out of that script so it can be tested, for the same reason
// docFenceRegions was: the failure mode is silent and self-confirming. This
// parser feeds a check that asserts every tool the page shows still runs in the
// build script. A parser that quietly finds NO tools makes that check pass on
// every page forever, and a passing check is indistinguishable from a correct
// one from the outside. So the cases it has to get right are pinned in tests
// rather than left to the corpus happening to exercise them.

// Shell builtins and control words, plus the plumbing whose flags belong to
// quickstart_web rather than to any build script.
const IGNORED = new Set([
  // the closing word of a brace group — `{ head -1 x; tail -n +2 x; } | bgzip`
  // is one command's input built from several, and `}` lands where a tool name
  // goes. The opening `{` is stepped over in toolsAndFlags instead, since the
  // command it groups follows it on the same line.
  '}',
  ':',
  'cd',
  'echo',
  'export',
  'for',
  'do',
  'done',
  'if',
  'then',
  'else',
  'elif',
  'fi',
  'while',
  'set',
  'local',
  'return',
  'exit',
  'read',
  'printf',
  'cat',
  'mkdir',
  'rm',
  'mv',
  'cp',
  'test',
  'source',
  'eval',
  'trap',
  'shift',
  'curl',
  'wget',
  'npx',
  'bash',
  'sh',
])

/**
 * Split a shell snippet into invocations.
 *
 * Quote state is tracked across lines so the body of a multi-line `awk '…'`
 * program is not read as a series of commands, and backslash continuations are
 * joined so a wrapped command stays one. Both were false positives on the first
 * real run rather than hypotheticals: an awk program's `end=$2+2000;` and a
 * continuation's `gt=chr1.gt.vcf.gz` each parsed as a tool the script "did not
 * run", which is the shape of noise that gets a check deleted.
 */
export function invocations(body: string) {
  const out: string[] = []
  let current = ''
  let quote: string | null = null

  for (const raw of body.split('\n')) {
    // A comment only counts outside quotes; inside an awk program `#` is data.
    // Both annotations break an inference cycle: `quote` is assigned from `c`,
    // `c` comes from `line`, and `line` is chosen by `quote`.
    const line: string = quote ? raw : raw.replace(/(^|\s)#.*$/, '')
    for (let i = 0; i < line.length; i++) {
      const c: string = line[i]!
      if (quote) {
        if (c === quote) {
          quote = null
        }
      } else if (c === '"' || c === "'") {
        quote = c
      } else if (c === '|' || c === ';') {
        out.push(current)
        current = ''
        continue
      }
      current += c
    }
    if (quote) {
      current += '\n'
      continue
    }
    if (current.trimEnd().endsWith('\\')) {
      current = `${current.trimEnd().slice(0, -1)} `
      continue
    }
    out.push(current)
    current = ''
  }
  out.push(current)
  return out.filter(s => s.trim())
}

// A command word can arrive wrapped in a substitution — `n=$(samtools view -c
// x)`, `diff <(gzip -dc a | sort) b` — and the wrapper is punctuation, not the
// tool. The closing paren comes off only when the word is not itself a
// `name()` function definition, which is a line the page really does show.
function commandWord(word: string) {
  const opened = word.replace(/^[<$]?\(+/, '')
  return opened.includes('(') ? opened : opened.replace(/\)+$/, '')
}

// A word that runs something else, and is transparent here because the
// something else is what has to agree with the script.
//
//   - `in_pggb`, `in_cactus`, `jb`: shell functions the scripts define to run a
//     tool inside a container, and that their pages show the same way. Reading
//     the wrapper as the tool leaves the tool unchecked, which is where a swap
//     would hide.
//   - `python3`: `python3 hapibd_to_bed.py trio.ibd.gz …` asserts nothing about
//     the helper, and `python3` itself is in every build script, so the marker
//     was decorative on twenty fences. The helper's name is the distinctive
//     part, and `check-build-scripts.py` already treats it as the unit. `node
//     build_signal_zarr.ts` is the same case.
//
// `bash -c "…"` is not one of these, since what follows is a quoted string the
// parser already keeps whole, and neither is `python3 -c` or a `python3 - <<PY`
// heredoc: both leave a leading `-` that is skipped as not a command word.
const WRAPPERS = /^(in_[a-z0-9_]+|jb|python3?|node)$/

// Tools that dispatch on a subcommand. Without the subcommand these carry no
// information at all against a build script, since a script that runs `jbrowse`
// or `bcftools` once runs it a dozen times: a page showing `jbrowse make-pif`
// matched a script that only ever calls `jbrowse add-track`. Only tools whose
// first positional word is reliably a verb belong here, because the check has
// no way to know which words are values of the flags before them.
const DISPATCHERS = new Set([
  'bcftools',
  'diamond',
  'gfatools',
  'jbrowse',
  'odgi',
  'samtools',
  'vcftools',
  'vg',
])

// `--key=value` is the flag `--key`, and `-@ 8` is samtools' thread flag.
const FLAG = /^(--?[A-Za-z@][\w-]*)(?:=(.*))?$/

/**
 * The tool each invocation runs and the options it passes, each flag with the
 * word after it (or after its `=`) as its value, skipping shell builtins,
 * `VAR=value` prefixes and anything that is not a command word. The value is
 * a guess, since nothing says which flags take one, so it only ever ranks
 * script invocations against each other and never fails a page by itself.
 */
export function commands(body: string) {
  const found: {
    tool: string
    subcommand: string | undefined
    options: { flag: string; value: string | undefined }[]
  }[] = []
  for (const invocation of invocations(body)) {
    const words = invocation.trim().split(/\s+/).filter(Boolean)
    // Leading `VAR=value` assignments are not the command, and neither is a
    // brace group's opening `{`: skipping the word rather than the invocation
    // keeps the first command INSIDE the group — `{ head -1 x` is a `head` the
    // page shows and the check should be reading. An assignment FROM a command
    // substitution is the exception: the tool is inside the same word.
    let at = 0
    while (words[at] && /^([A-Za-z_]\w*=|\{$)/.test(words[at]!)) {
      const substituted = /^[A-Za-z_]\w*=(\$\(.+)$/.exec(words[at]!)
      if (substituted) {
        words[at] = substituted[1]!
        break
      }
      at++
    }
    if (words[at] && WRAPPERS.test(words[at]!) && words[at + 1]) {
      at++
      // `python -m jcvi.formats.gff bed …` names the module through a flag
      // rather than as a positional, so stepping over `python` alone lands on
      // `-m` and the invocation is dropped as not a command word. The four
      // synteny pages run jcvi this way and no other.
      if (words[at] === '-m' && words[at + 1]) {
        at++
      }
    }
    const tool = words[at] === undefined ? undefined : commandWord(words[at]!)
    if (tool && !IGNORED.has(tool) && !/^[-$"'({]/.test(tool)) {
      const rest = words.slice(at + 1)
      const options = rest.flatMap((word, i) => {
        const flag = FLAG.exec(word)
        const next = rest[i + 1]
        return flag
          ? [
              {
                flag: flag[1]!,
                value:
                  flag[2] ?? (next && !next.startsWith('-') ? next : undefined),
              },
            ]
          : []
      })
      const sub = words[at + 1]
      const subcommand =
        DISPATCHERS.has(tool) && sub && /^[a-z][a-z0-9-]*$/.test(sub)
          ? sub
          : undefined
      found.push({ tool, subcommand, options })
    }
  }
  return found
}

type Command = ReturnType<typeof commands>[number]

/**
 * The tool each invocation runs and the flags it passes. A dispatching tool's
 * subcommand rides along with the flags, since it has to agree with the script
 * for the same reason they do.
 */
export function toolsAndFlags(body: string) {
  return commands(body).map(({ tool, subcommand, options }) => ({
    tool,
    flags: [...(subcommand ? [subcommand] : []), ...options.map(o => o.flag)],
  }))
}

// Flags that change how a run goes but not what it writes, so a page may leave
// them off a command its script passes them to. Named by what they do, and
// spelled `tool flag` where the letter means something else in another tool:
// `-p` is liftoff's threads and minimap2's secondary-to-primary ratio.
const HOUSEKEEPING = {
  overwrite: ['--force', 'tabix -f', 'hmmpress -f', 'unzip -o'],
  quiet: ['--quiet', '--no-progressbar', 'unzip -q'],
  threads: ['--threads', '--cpus', '-@', 'minimap2 -t', 'liftoff -p'],
  outputPlace: [
    '--outdir',
    '--workDir',
    'liftoff -dir',
    'unzip -d',
    'bgzip -c',
  ],
}

const housekeeping = new Set(Object.values(HOUSEKEEPING).flat())

const isHousekeeping = (tool: string, flag: string) =>
  housekeeping.has(flag) || housekeeping.has(`${tool} ${flag}`)

// A value both sides spell out — a preset, a cutoff, a format — as opposed to
// a filename the page generalized or a `$VAR` the script fills in.
const literal = (value: string | undefined) =>
  value !== undefined && /^(\w[\w+:,-]*|\d*\.\d+)$/.test(value)

function valuesByFlag(command: Command) {
  const values = new Map<string, Set<string>>()
  for (const { flag, value } of command.options) {
    const seen = values.get(flag) ?? new Set<string>()
    if (literal(value)) {
      seen.add(value!)
    }
    values.set(flag, seen)
  }
  return values
}

/**
 * The flags the script passes that a page's invocation leaves off, read
 * against the script's nearest invocation of the same tool and subcommand.
 * Scripts run minimap2 or minigraph several ways, so a union of every flag a
 * tool gets would fail any page showing one of them. Nearest is, in order: the
 * fewest flags whose literal values disagree (`-x asm20` is not `-x asm5`),
 * the fewest left off, the most in common, so reordering the script cannot
 * change which call a page is read against. Undefined when the script never
 * runs the tool that way.
 */
export function unshownFlags(shown: Command, script: Command[]) {
  const onPage = valuesByFlag(shown)
  return script
    .filter(s => s.tool === shown.tool && s.subcommand === shown.subcommand)
    .map(s => {
      const flags = [...valuesByFlag(s)].filter(
        ([flag]) => !isHousekeeping(s.tool, flag),
      )
      const common = flags.filter(([flag]) => onPage.has(flag))
      return {
        missing: flags.filter(([flag]) => !onPage.has(flag)).map(([f]) => f),
        common: common.length,
        conflicts: common.filter(([flag, values]) => {
          const page = onPage.get(flag)!
          return (
            values.size > 0 &&
            page.size > 0 &&
            ![...values].some(v => page.has(v))
          )
        }).length,
      }
    })
    .sort(
      (a, b) =>
        a.conflicts - b.conflicts ||
        a.missing.length - b.missing.length ||
        b.common - a.common,
    )[0]?.missing
}

const MARKER = /^<!--\s*from:\s*(\S+?)(?:\s+omits:((?:\s+-\S+)+))?\s*-->$/

/**
 * A `<!-- from: scripts/X.sh omits: -u -->` marker's script and omitted flags,
 * `malformed` for a line that opens like one and does not parse — a misspelt
 * `omit:` must not quietly switch the fence's checks off — and undefined for
 * any other line.
 */
export function fromMarker(line: string) {
  const text = line.trim()
  const marker = MARKER.exec(text)
  return marker
    ? { spec: marker[1]!, omits: marker[2]?.trim().split(/\s+/) ?? [] }
    : /^<!--\s*from:/.test(text)
      ? { malformed: text }
      : undefined
}

/**
 * The reverse direction for one bash fence: each flag the script's nearest
 * invocations pass that the fence leaves off and the marker does not name, and
 * each `omits:` flag that is no longer left off, so the marker cannot go stale.
 */
export function unshownProblems(body: string, script: string, omits: string[]) {
  const scriptCommands = commands(script)
  const unshown = commands(body).flatMap(
    shown =>
      unshownFlags(shown, scriptCommands)?.map(flag => ({
        tool: shown.tool,
        flag,
      })) ?? [],
  )
  return {
    unshown: unshown.filter(u => !omits.includes(u.flag)),
    stale: omits.filter(f => !unshown.some(u => u.flag === f)),
  }
}
