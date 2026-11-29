import { hostedListing } from '@jbrowse/launch-args'

const LISTING = { command: 'jb2export', out: 'out.svg' }

export async function runList(positionals: string[]) {
  const { text, matched } = await hostedListing(positionals, LISTING)
  if (matched === 0) {
    process.exitCode = 1
  }
  return text
}
