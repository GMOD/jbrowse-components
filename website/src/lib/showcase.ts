import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { CODE_BASE, liveHref } from './code-base.ts'
import { entrySlug } from './docs-sidebar.ts'
import {
  TUTORIAL_CATEGORIES,
  TUTORIAL_EXTRA_DOCS,
  TUTORIAL_FALLBACK,
  TUTORIAL_ORDER,
} from './guide-categories.ts'
import { figureLiveRefs } from './liveLinks.generated.ts'
import { PROTEIN_DEMO_SPECS, TUTORIAL_THUMB_SPECS } from './tutorial-thumbs.ts'

interface DocEntry {
  id: string
  data: { title: string; tutorial_category?: string }
}

export const genomePreviewFigure = 'home/tp53_promoter'

const trackSelector = {
  widgets: {
    hierarchicalTrackSelector: {
      id: 'hierarchicalTrackSelector',
      type: 'HierarchicalTrackSelectorWidget',
      view: 'main',
    },
  },
  activeWidgets: { hierarchicalTrackSelector: 'hierarchicalTrackSelector' },
}

function genomeHref(
  name: string,
  assembly: string,
  loc: string,
  tracks: string[],
) {
  const session = {
    session: {
      name,
      views: [
        {
          id: 'main',
          type: 'LinearGenomeView',
          init: { assembly, loc, tracks },
        },
      ],
      ...trackSelector,
    },
  }
  return `${CODE_BASE}?session=json-${encodeURIComponent(JSON.stringify(session))}`
}

export const referenceGenomes = [
  {
    name: 'Human (hg38)',
    open: genomeHref('Human (hg38)', 'hg38', 'chr17:7,661,000-7,690,000', [
      'mane_hg38',
    ]),
    full: 'https://genomes.jbrowse.org/ucsc/hg38/',
  },
  {
    name: 'Human (hg19)',
    open: genomeHref('Human (hg19)', 'hg19', 'chr17:7,566,000-7,595,000', [
      'ncbi_gff_hg19',
    ]),
    full: 'https://genomes.jbrowse.org/ucsc/hg19/',
  },
]

function missing(what: string): never {
  throw new Error(`showcase.ts: ${what}`)
}

const figureSizes = new Map(
  readFileSync(join(process.cwd(), '..', 'figures.lock'), 'utf8')
    .split('\n')
    .flatMap(line => {
      const [path = '', size = ''] = line.split(' ')
      const [width, height] = size.split('x').map(Number)
      // eslint-disable-next-line no-restricted-syntax -- a site figure, not a data file
      const name = /^website\/static\/img\/(.+)\.png$/.exec(path)?.[1]
      return name !== undefined && width && height
        ? [[name, { width, height }] as const]
        : []
    }),
)

const DEMO_WIDTH = 1200

function demoImageSize(figure: string) {
  const size =
    figureSizes.get(figure) ?? missing(`${figure} is not in figures.lock`)
  const width = Math.min(size.width, DEMO_WIDTH)
  return { width, height: Math.round((size.height * width) / size.width) }
}

function docHref(baseUrl: string, entry: DocEntry) {
  return `${baseUrl}/docs/${entrySlug(entry.id)}/`
}

export function figureLiveHref(name: string) {
  const ref = figureLiveRefs[name]
  return ref === undefined ? missing(`${name} has no live link`) : liveHref(ref)
}

function tutorialDoc(docs: DocEntry[], key: string) {
  return (
    docs.find(d => d.id === `tutorials/${key}`) ??
    docs.find(d => d.id === key) ??
    missing(`${key} is not a tutorial`)
  )
}

const rank = (key: string) => {
  const i = TUTORIAL_ORDER.indexOf(key)
  return i === -1 ? TUTORIAL_ORDER.length : i
}

// A figure's picture and live link, for a demo card keyed `key`.
function demoFigure(key: string, src: string, baseUrl: string) {
  // eslint-disable-next-line no-restricted-syntax -- a site figure, not a data file
  const figure = src.replace(/\.png$/, '')
  const ref = figureLiveRefs[figure]
  return {
    key,
    live: ref === undefined ? undefined : liveHref(ref),
    img: `${baseUrl}/img/demo-figures/${key}.webp`,
    ...demoImageSize(figure),
  }
}

function proteinDemos(docs: DocEntry[], baseUrl: string) {
  return Object.entries(PROTEIN_DEMO_SPECS).map(
    ([key, { src, title, caption, doc }]) => ({
      ...demoFigure(key, src, baseUrl),
      title,
      caption,
      href: docHref(
        baseUrl,
        docs.find(d => d.id === doc) ?? missing(`${doc} is not a page`),
      ),
    }),
  )
}

export function demoSections(docs: DocEntry[], baseUrl: string) {
  const demos = Object.entries(TUTORIAL_THUMB_SPECS)
    .flatMap(([key, { src, caption }]) =>
      caption === undefined ? [] : [{ key, src, caption }],
    )
    .map(({ key, src, caption }) => {
      const entry = tutorialDoc(docs, key)
      return {
        ...demoFigure(key, src, baseUrl),
        caption,
        title: entry.data.title,
        href: docHref(baseUrl, entry),
        category:
          TUTORIAL_EXTRA_DOCS[key] ??
          entry.data.tutorial_category ??
          TUTORIAL_FALLBACK,
      }
    })
    .sort((a, b) => rank(a.key) - rank(b.key))
  return [
    ...[...TUTORIAL_CATEGORIES, TUTORIAL_FALLBACK].map(category => ({
      category,
      demos: demos.filter(d => d.category === category),
    })),
    {
      category: 'Disease variants on protein structures',
      demos: proteinDemos(docs, baseUrl),
    },
  ].filter(section => section.demos.length > 0)
}
