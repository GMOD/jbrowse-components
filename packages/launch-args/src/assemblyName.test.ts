import { assemblyNamed, exactAssembly, findAssembly } from './assemblyName.ts'

const assemblies = [
  { name: 'GRCh38', aliases: ['hg38'] },
  { name: 'hg38' },
  { name: 'mm39' },
  { name: 'MM39' },
]

test('a name wins over an alias, and either over a match ignoring case', () => {
  expect(findAssembly(assemblies, 'hg38')?.name).toBe('hg38')
  expect(findAssembly(assemblies, 'grch38')?.name).toBe('GRCh38')
  expect(findAssembly(assemblies, 'MM39')?.name).toBe('MM39')
  expect(findAssembly(assemblies, 'canFam6')).toBeUndefined()
})

test('a config or session name is matched exactly, as the app matches it', () => {
  expect(exactAssembly(assemblies, 'hg38')?.name).toBe('hg38')
  expect(exactAssembly(assemblies, 'GRCh38')?.name).toBe('GRCh38')
  expect(exactAssembly(assemblies, 'HG38')).toBeUndefined()
  expect(exactAssembly(assemblies, 'Mm39')).toBeUndefined()
})

test('two assemblies matching only ignoring case are an error', () => {
  expect(() => findAssembly(assemblies, 'Mm39')).toThrow(
    'assembly "Mm39" matches mm39 and MM39 ignoring case; give its exact name',
  )
})

test('a miss names the assemblies there are', () => {
  expect(() => assemblyNamed(assemblies, 'canFam6', 'c.json')).toThrow(
    'assembly "canFam6" is not in c.json, which has GRCh38, hg38, mm39, MM39',
  )
  expect(() => assemblyNamed([], 'canFam6')).toThrow(
    'assembly "canFam6" is not in the config, which has none',
  )
})
