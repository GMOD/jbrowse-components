import { fencedLines } from './docFenceRegions.ts'

const NEW_ITEM = /^\s*(?:[-*]|\d+\.)\s/
const NOT_PROSE = /^\s*(?:\||#|<|:::|\[\^[^\]]+\]:\s*$)/

/** Paragraphs and list items of `text` longer than `maxWords`, code left out. */
export function longBlocks(text: string, maxWords: number) {
  const body = text.replace(/^---\n[\s\S]*?\n---\n/, '')
  const lines = body.split('\n')
  const fenced = fencedLines(lines)
  const blocks: string[][] = [[]]
  for (const [i, line] of lines.entries()) {
    if (fenced[i] || !line.trim() || NOT_PROSE.test(line)) {
      blocks.push([])
    } else if (NEW_ITEM.test(line)) {
      blocks.push([line])
    } else {
      blocks.at(-1)!.push(line)
    }
  }
  return blocks
    .map(block =>
      block
        .join(' ')
        .replaceAll(/<!--.*?-->/g, '')
        .replaceAll(/\]\([^)]*\)/g, ']')
        .split(/\s+/)
        .filter(Boolean),
    )
    .filter(words => words.length > maxWords)
    .map(words => ({
      words: words.length,
      start: words.slice(0, 10).join(' '),
    }))
}
