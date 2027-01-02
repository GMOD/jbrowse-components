import '@testing-library/jest-dom'

import { fireEvent, render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import AssemblySelector from './AssemblySelector.tsx'

import type { AbstractSessionModel } from '../util/index.ts'
import type { FormEvent } from 'react'

function makeSession(
  assemblyNames: string[],
  displayNames?: Record<string, string>,
  resolvable: Record<string, string> = {},
) {
  return {
    assemblyNames,
    assemblyManager: {
      get: (name: string) =>
        displayNames
          ? { displayName: displayNames[name], category: [] }
          : resolvable[name]
            ? { displayName: resolvable[name], category: [] }
            : undefined,
      getCanonicalAssemblyName: (name: string) =>
        name === 'GRCh38' ? 'hg38' : resolvable[name] ? name : undefined,
    },
  } as unknown as AbstractSessionModel
}

test('an alias shows as the assembly it names', () => {
  const session = makeSession(['hg19', 'hg38'])
  const { getByRole } = render(
    <AssemblySelector
      session={session}
      selected="GRCh38"
      onChange={() => {}}
    />,
  )
  expect(getByRole('combobox')).toHaveTextContent('hg38')
})

// the read panel of a read-vs-ref view: the form submits to an assembly no
// picker offers, and an empty selector read as nothing chosen
test('a resolvable assembly the host does not offer still shows', () => {
  const session = makeSession(['hg38'], undefined, { readvsref: 'Reads' })
  const { getByRole } = render(
    <AssemblySelector
      session={session}
      selected="readvsref"
      onChange={() => {}}
    />,
  )
  expect(getByRole('combobox')).toHaveTextContent('Reads')
})

test('a removed assembly shows no selection', () => {
  const session = makeSession(['hg38'])
  const { getByRole } = render(
    <AssemblySelector session={session} selected="gone" onChange={() => {}} />,
  )
  expect(getByRole('combobox')).not.toHaveTextContent('gone')
})

test('renders assembly names as menu items', async () => {
  const session = makeSession(['hg19', 'hg38'])
  const { getByRole, findByText } = render(
    <AssemblySelector session={session} selected="hg19" onChange={() => {}} />,
  )
  fireEvent.mouseDown(getByRole('combobox'))
  expect(await findByText('hg38')).toBeTruthy()
})

test('calls onChange when user selects an assembly', async () => {
  const session = makeSession(['hg19', 'hg38'])
  const onChange = jest.fn()
  const { getByRole, findAllByText } = render(
    <AssemblySelector session={session} selected="hg19" onChange={onChange} />,
  )
  fireEvent.mouseDown(getByRole('combobox'))
  fireEvent.click((await findAllByText('hg38'))[0]!)
  expect(onChange).toHaveBeenCalledWith('hg38')
})

test('shows displayName when available', () => {
  const session = makeSession(['hg19'], { hg19: 'Human (hg19)' })
  const { getByText } = render(
    <AssemblySelector session={session} selected="hg19" onChange={() => {}} />,
  )
  expect(getByText('Human (hg19)')).toBeInTheDocument()
})

test('shows error and disables select when no assemblies configured', () => {
  const session = makeSession([])
  const { getByRole, getByText } = render(
    <AssemblySelector session={session} onChange={() => {}} />,
  )
  expect(getByRole('combobox')).toHaveAttribute('aria-disabled', 'true')
  expect(getByText('No configured assemblies')).toBeInTheDocument()
})

describe('a grouped or long list', () => {
  function renderPicker(
    assemblies: Record<
      string,
      { displayName?: string; category?: string[]; aliases?: string[] }
    >,
  ) {
    const onChange = jest.fn()
    const onSubmit = jest.fn((event: FormEvent) => {
      event.preventDefault()
    })
    const names = Object.keys(assemblies)
    const session = {
      assemblyNames: names,
      assemblyManager: {
        get: (name: string) =>
          assemblies[name] && {
            displayName: name,
            category: [],
            aliases: [],
            ...assemblies[name],
          },
        getCanonicalAssemblyName: () => undefined,
      },
    } as unknown as AbstractSessionModel
    const result = render(
      <form onSubmit={onSubmit}>
        <AssemblySelector
          session={session}
          selected={names[0]}
          onChange={onChange}
        />
        <button type="submit">Open</button>
      </form>,
    )
    return { ...result, onChange, onSubmit, user: userEvent.setup() }
  }

  const versions = {
    a2: { displayName: 'GenomeA v2', category: ['Current'] },
    a1: { displayName: 'GenomeA v1', category: ['Older', '2024'] },
    b2: { displayName: 'GenomeB v2', category: ['Current'] },
    misc: {},
  }

  test('headings keep config order, after what has no category', async () => {
    const { getByRole, getByText, getAllByRole, user } = renderPicker(versions)
    await user.click(getByRole('combobox'))
    expect(getAllByRole('option').map(o => o.textContent)).toEqual([
      'misc',
      'GenomeA v2',
      'GenomeB v2',
      'GenomeA v1',
    ])
    expect(getByText('Current')).toBeInTheDocument()
    expect(getByText('Older > 2024')).toBeInTheDocument()
  })

  test('Enter picks the first match and leaves the form unsubmitted', async () => {
    const { getByRole, onChange, onSubmit, user } = renderPicker(versions)
    await user.click(getByRole('combobox'))
    await user.keyboard('older{Enter}')
    expect(onChange).toHaveBeenCalledWith('a1')
    expect(onSubmit).not.toHaveBeenCalled()
  })

  test('clicking Open after typing submits the match', async () => {
    const { getByRole, getByText, onChange, onSubmit, user } =
      renderPicker(versions)
    await user.click(getByRole('combobox'))
    await user.keyboard('older ')
    await user.click(getByText('Open'))
    expect(onChange).toHaveBeenCalledWith('a1')
    expect(onChange.mock.invocationCallOrder[0]).toBeLessThan(
      onSubmit.mock.invocationCallOrder[0]!,
    )
  })

  test('leaving an untouched list keeps the selection', async () => {
    const { getByRole, getByText, onChange, user } = renderPicker(versions)
    await user.click(getByRole('combobox'))
    await user.hover(getByText('GenomeB v2'))
    await user.click(getByText('Open'))
    expect(onChange).not.toHaveBeenCalled()
  })

  test('a whole name picks that one over a longer name listed first', async () => {
    const { getByRole, onChange, user } = renderPicker({
      'Genome1A.v2': { category: ['Current'] },
      Genome1A: { category: ['Older'] },
    })
    await user.click(getByRole('combobox'))
    await user.keyboard('genome1a{Enter}')
    expect(onChange).toHaveBeenCalledWith('Genome1A')
  })

  test.each(['genome1a', 'GCA_1.1'])(
    'the whole name or alias %s picks its assembly over a display name holding it, listed first',
    async typed => {
      const { getByRole, onChange, user } = renderPicker({
        'Genome1A.v2': {
          displayName: 'Genome1A GCA_1.1 second version',
          category: ['Current'],
        },
        Genome1A: {
          displayName: 'First version',
          category: ['Older'],
          aliases: ['GCA_1.1'],
        },
      })
      await user.click(getByRole('combobox'))
      await user.keyboard(typed)
      await user.keyboard('{Enter}')
      expect(onChange).toHaveBeenCalledWith('Genome1A')
    },
  )

  test('Enter on text that matches nothing does not submit', async () => {
    const { getByRole, onChange, onSubmit, user } = renderPicker(versions)
    await user.click(getByRole('combobox'))
    await user.keyboard('zzz{Enter}')
    expect(onChange).not.toHaveBeenCalled()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  test('a long list with no categories is searched by alias', async () => {
    const { getByRole, onChange, user } = renderPicker({
      ...Object.fromEntries(
        Array.from({ length: 16 }, (_, i) => [`genome${i}`, {}]),
      ),
      hg38: { aliases: ['GRCh38'] },
    })
    await user.click(getByRole('combobox'))
    await user.keyboard('grch{Enter}')
    expect(onChange).toHaveBeenCalledWith('hg38')
  })
})
