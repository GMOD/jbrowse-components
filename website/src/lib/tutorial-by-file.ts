// The "You have / Tutorial" table of config_guides/synteny_track.md, which the
// tutorials landing page repeats above the synteny cards. The guide holds the
// only copy.
export interface TutorialByFile {
  // text at even indexes, code at odd ones
  have: string[]
  // a tutorial's id in the docs collection
  tutorial: string
}

const HEADING = '{#tutorial-by-file}'
const ROW = /^\| (.+?) +\| \[\]\(\/docs\/(tutorials\/\w+)\) +\|$/

export function tutorialsByFile(guide: string): TutorialByFile[] {
  const section = guide.split(HEADING)[1]?.split(/^## /m)[0] ?? ''
  const rows = section.split('\n').flatMap(line => {
    const m = ROW.exec(line)
    return m ? [{ have: m[1]!.split('`'), tutorial: m[2]! }] : []
  })
  if (rows.length === 0) {
    throw new Error(`no table under the ${HEADING} heading`)
  }
  return rows
}
