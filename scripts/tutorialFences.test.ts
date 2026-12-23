import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'

import { runnableFences } from './tutorialFences.ts'

const page = `# Title
<!-- BEGIN GENERATED TUTORIAL_INSTALL -->
\`\`\`bash
apt install x
\`\`\`
<!-- END GENERATED TUTORIAL_INSTALL -->
## Count
\`\`\`bash
# a comment
## not a heading
count
\`\`\`

\`\`\`text output
3
\`\`\`
\`\`\`json addtrack
{}
\`\`\`
\`\`\`python
go()
\`\`\`
## Reproduce it end to end {#reproduce}
<!-- BEGIN GENERATED CUTS -->
<!-- END GENERATED CUTS -->
\`\`\`bash
bash build.sh
\`\`\`
## See also
`

test('takes the body fences, with the output printed under one', () => {
  expect(runnableFences(page)).toEqual([
    {
      id: '8.sh',
      line: 8,
      code: '# a comment\n## not a heading\ncount\n',
      output: '3\n',
    },
    { id: '20.py', line: 20, code: 'go()\n', output: undefined },
  ])
})

test('each page test names every runnable fence of its page', () => {
  const dir = path.join(__dirname, 'tutorial-fences')
  for (const file of readdirSync(dir).filter(f => f !== 'lib.sh')) {
    const fences = runnableFences(
      readFileSync(
        path.join(
          __dirname,
          '../website/docs/tutorials',
          file.replace(/\.sh$/, '.md'),
        ),
        'utf8',
      ),
    )
    const named = [
      ...readFileSync(path.join(dir, file), 'utf8').matchAll(
        /\b(?:run_fence|fence|skip_fence) '([^']+)'/g,
      ),
    ].map(m => m[1]!)
    const hits = named.map(text => fences.filter(f => f.code.includes(text)))
    expect(named.filter((_, i) => hits[i]!.length !== 1)).toEqual([])
    const tested = new Set(hits.flat())
    expect(fences.filter(f => !tested.has(f)).map(f => f.code)).toEqual([])
  }
})
