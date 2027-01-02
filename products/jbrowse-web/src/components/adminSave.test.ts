import { createAdminSave } from './adminSave.ts'

function setup() {
  const posts: { name: string; answer: (r: Response) => void }[] = []
  jest.spyOn(globalThis, 'fetch').mockImplementation(
    (_url, init) =>
      new Promise(answer => {
        const { config } = JSON.parse(`${init!.body}`) as {
          config: { name: string }
        }
        posts.push({ name: config.name, answer })
      }),
  )
  const errors: string[] = []
  const save = createAdminSave({
    adminKey: 'k',
    onError: e => {
      errors.push(`${e}`)
    },
  })
  return { posts, errors, save }
}

afterEach(() => {
  jest.restoreAllMocks()
})

test('edits made during a post wait for it, and only the newest is sent', async () => {
  const { posts, save } = setup()
  const saved = save({ name: 'first' })
  void save({ name: 'second' })
  void save({ name: 'third' })
  expect(posts.map(p => p.name)).toEqual(['first'])

  posts[0]!.answer(new Response('ok'))
  await new Promise(resolve => setTimeout(resolve, 0))
  expect(posts.map(p => p.name)).toEqual(['first', 'third'])
  posts[1]!.answer(new Response('ok'))
  await saved
})

test('a refused post is reported, and the next edit still goes out', async () => {
  const { posts, errors, save } = setup()
  const saved = save({ name: 'first' })
  posts[0]!.answer(new Response('bad admin key', { status: 401 }))
  await saved
  expect(errors).toEqual(['Error: HTTP 401 — bad admin key'])

  void save({ name: 'second' })
  expect(posts.map(p => p.name)).toEqual(['first', 'second'])
})
