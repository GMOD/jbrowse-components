import { longBlocks } from './longBlocks.ts'

const words = (n: number) => Array.from({ length: n }, () => 'word').join(' ')

test('counts a paragraph wrapped over several lines as one block', () => {
  const [block] = longBlocks(`${words(30)}\n${words(31)}\n`, 60)
  expect(block?.words).toBe(61)
})

test('counts each bullet by itself', () => {
  expect(longBlocks(`- ${words(40)}\n- ${words(40)}\n`, 60)).toEqual([])
  expect(longBlocks(`- ${words(20)}\n- ${words(65)}\n`, 60)).toHaveLength(1)
})

test('leaves out frontmatter, fences, tables, headings and link targets', () => {
  const long = words(80)
  expect(
    longBlocks(
      `---\ndescription: ${long}\n---\n\n## ${long}\n\n| ${long} |\n\n\`\`\`bash\n${long}\n\`\`\`\n`,
      60,
    ),
  ).toEqual([])
  expect(longBlocks(`${words(59)} [a b](/docs/x "${long}")`, 61)).toEqual([])
})
