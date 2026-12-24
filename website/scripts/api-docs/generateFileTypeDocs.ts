import {
  rewriteGroupedMarkerBlocks,
  rewriteMarkerBlock,
} from '../markerDocs.ts'
import { forEachJSDoc, parsePipeTags, tagName } from './jsDocTags.ts'
import { markdownTable, tableCell } from './markdown.ts'

import type { DisplayTrackLink } from './docProgram.ts'
import type { SourceCorpus } from './sourceCorpus.ts'

// Render the format -> adapter -> track type tables into the "Supported file
// types" guide straight from the adapter config schemas, so the routing table
// can never drift from the code. It was hand-maintained and had gone wrong in
// both directions: a new adapter simply never appeared, and BedpeAdapter was
// filed under FeatureTrack when every bedpe track in test_data/ is a
// VariantTrack (its `#trackType` tag said so all along).
//
// An adapter opts into the table by adding a `#fileFormat` tag alongside the
// `#config`/`#trackType` tags it already carries:
//
//   /**
//    * #config BedpeAdapter
//    * #trackType VariantTrack
//    * #fileFormat variants | BEDPE
//    */
//
// i.e. `#fileFormat <group> | <format label> | <note>`, where the note is
// optional. The adapter name comes from `#config` and the track type from
// `#trackType`, so neither is restated here. A guide opts a group in with a
// marker pair, regenerated on `pnpm autogen`:
//
//   <!-- BEGIN GENERATED FILE_TYPES variants -->
//   <!-- END GENERATED FILE_TYPES variants -->
//
// Editing between the markers is pointless — it is overwritten on regen.
//
// The same tags render the short list a page shows instead of the tables, one
// line per group, under `<!-- BEGIN GENERATED FILE_FORMAT_LIST -->`.

export interface Row {
  format: string
  adapter: string
  trackType: string
  note: string
}

// Adapters that are not configured as a track's `adapter` slot: their "track
// type" column names where the config actually goes instead.
const NON_TRACK_SLOTS: Record<string, string> = {
  ReferenceSequenceTrack: 'assembly `sequence`',
  TextSearchAdapter: '`aggregateTextSearchAdapters` / `textSearch`',
}

// Collect every `#fileFormat`-tagged adapter, grouped by its `#fileFormat`
// group and preserving source order within a group. The tags sit in the same
// JSDoc comment as `#config`, which is attached to the configSchema variable
// statement.
function collectFormats(corpus: SourceCorpus, groups: Record<string, Row[]>) {
  for (const file of corpus.files) {
    const text = corpus.read(file)
    if (!text.includes('#fileFormat')) {
      continue
    }
    forEachJSDoc(corpus.parse(file), comment => {
      const tags = parsePipeTags(comment, 'fileFormat', file)
      if (tags.length) {
        const adapter = tagName(comment, 'config')
        if (!adapter) {
          throw new Error(`${file}: #fileFormat tag with no #config name`)
        }
        const trackType = tagName(comment, 'trackType')
        if (!trackType) {
          throw new Error(
            `${file}: ${adapter} has #fileFormat but no #trackType`,
          )
        }
        for (const [group, format, note] of tags) {
          ;(groups[group] ??= []).push({ format, adapter, trackType, note })
        }
      }
    })
  }
}

// A track type is rendered as a link to its own config page, except for the
// pseudo-types that name a non-track config slot.
function trackTypeCell(trackType: string) {
  return (
    NON_TRACK_SLOTS[trackType] ?? `[](/docs/config/${trackType.toLowerCase()})`
  )
}

// Rows are sorted by format label rather than left in source order, which is
// git-ls-files order and so groups by plugin directory — putting e.g. BigWig
// after GC content for no reason a reader can see.
function renderTable(rows: Row[]) {
  const anyNote = rows.some(r => r.note)
  return markdownTable(
    ['Format', 'Adapter', 'Track type', ...(anyNote ? ['Notes'] : [])],
    [...rows]
      .sort((a, b) => a.format.localeCompare(b.format, 'en'))
      .map(
        r =>
          `| ${[
            tableCell(r.format),
            `[](/docs/config/${r.adapter.toLowerCase()})`,
            trackTypeCell(r.trackType),
            ...(anyNote ? [tableCell(r.note)] : []),
          ].join(' | ')} |`,
      ),
  )
}

// The groups the short list names, in reading order, and the ones it leaves out
// because they are not a format somebody has data in.
const LIST_HEADINGS: Record<string, string> = {
  sequence: 'Sequence',
  alignments: 'Alignments',
  feature: 'Genes and features',
  quantitative: 'Quantitative signal',
  variants: 'Variants',
  synteny: 'Synteny',
  maf: 'Multiple alignment',
  hic: 'Hi-C',
  gwas: 'GWAS and LD',
}
const UNLISTED_GROUPS = new Set(['textsearch', 'inline'])

// Adapters that compute from, or combine, files another adapter already lists.
const UNLISTED_ADAPTERS = new Set([
  'GCContentAdapter',
  'HicViewpointAdapter',
  'MultiPairwiseSyntenyAdapter',
  'MultiWiggleAdapter',
])

// "BED (plain)" and "BED (tabix)" are both BED to someone asking whether their
// file opens, so a label drops its parenthetical and repeats collapse.
export function renderFormatList(groups: Record<string, Row[]>) {
  const unplaced = Object.keys(groups).filter(
    group => !(group in LIST_HEADINGS) && !UNLISTED_GROUPS.has(group),
  )
  if (unplaced.length > 0) {
    throw new Error(
      `#fileFormat group(s) ${unplaced.join(', ')} have no heading in LIST_HEADINGS, so the short format list would leave them out`,
    )
  }
  return Object.entries(LIST_HEADINGS)
    .map(([group, heading]) => {
      const names = (groups[group] ?? [])
        .filter(row => !UNLISTED_ADAPTERS.has(row.adapter))
        .map(row => row.format.replace(/\s*\([^)]*\)$/, ''))
        .sort((a, b) => a.localeCompare(b, 'en'))
      return `- **${heading}** - ${[...new Set(names)].join(', ')}`
    })
    .join('\n')
}

export function writeFileTypeDocs(corpus: SourceCorpus) {
  const groups: Record<string, Row[]> = {}
  collectFormats(corpus, groups)
  const { changed, seen } = rewriteGroupedMarkerBlocks(
    'FILE_TYPES',
    (group, file) => {
      const rows = groups[group]
      if (!rows) {
        throw new Error(
          `${file}: FILE_TYPES group "${group}" has no #fileFormat-tagged adapters`,
        )
      }
      return renderTable(rows)
    },
  )
  // A tagged adapter whose group no page renders is a silent no-op — the whole
  // point of the tag is that a new adapter shows up without anyone editing the
  // guide, so an unrendered group means the tag has a typo.
  for (const group of Object.keys(groups)) {
    if (!seen.has(group)) {
      throw new Error(
        `#fileFormat group "${group}" is not rendered by any doc — no <!-- BEGIN GENERATED FILE_TYPES ${group} --> marker found`,
      )
    }
  }
  return [
    ...changed,
    ...rewriteMarkerBlock('FILE_FORMAT_LIST', renderFormatList(groups)),
  ]
}

// The track -> display table in the tracks guide, from the same
// `new DisplayType({ name, trackType })` registrations that drive the "Display
// types" section of each Track's config page. Needs no tagging at all. The
// hand-written version listed 5 of the 11 track types and silently omitted
// MafTrack/GWASTrack/HicTrack/SyntenyTrack/LDTrack, each of which has its own
// guide page in the same directory.
//
// Not every registered type has a config page: a few one-off displays carry no
// #config tag. Link only what exists, so the table can still name them without
// emitting a dead link that fails the CI anchor check.
export function writeDisplayTypeDocs(
  displayTypesByTrack: Map<string, string[]>,
  configNames: Set<string>,
) {
  const link = (name: string) =>
    configNames.has(name) ? `[](/docs/config/${name.toLowerCase()})` : name
  const rows = [...displayTypesByTrack]
    .sort(([a], [b]) => a.localeCompare(b, 'en'))
    .map(
      ([trackType, displays]) =>
        `| ${link(trackType)} | ${[...displays]
          .sort((a, b) => a.localeCompare(b, 'en'))
          .map(link)
          .join('<br/>')} |`,
    )
  return rewriteMarkerBlock(
    'DISPLAY_TYPES',
    markdownTable(['Track type', 'Display types'], rows),
  )
}

/**
 * The same registrations read along the other axis: which view each display
 * renders in. `DISPLAY_TYPES` answers "what can I draw this track as"; this
 * answers "one track, several views", which is the thing the creating_display
 * guide is explaining and which it used to illustrate with three hand-picked
 * examples.
 *
 * Grouped by track type so a track owning displays in more than one view — the
 * whole point — reads as one row.
 */
export function assertEveryDisplayDeclaresAViewType(links: DisplayTrackLink[]) {
  const untyped = links.filter(l => !l.viewType).map(l => l.displayName)
  if (untyped.length > 0) {
    throw new Error(
      `these DisplayType registrations declare a trackType but no string-literal viewType, so they would render a blank cell in the creating_display guide: ${[...new Set(untyped)].sort().join(', ')}`,
    )
  }
}

export function writeDisplayViewTypeDocs(
  links: DisplayTrackLink[],
  configNames: Set<string>,
) {
  const link = (name: string) =>
    configNames.has(name) ? `[](/docs/config/${name.toLowerCase()})` : name
  const byTrack = new Map<string, DisplayTrackLink[]>()
  for (const l of links) {
    const seen = byTrack.get(l.trackType)
    if (seen) {
      // extractWithComment can emit the same link twice (the VariableStatement
      // and its inner declaration)
      if (!seen.some(s => s.displayName === l.displayName)) {
        seen.push(l)
      }
    } else {
      byTrack.set(l.trackType, [l])
    }
  }
  const rows = [...byTrack]
    .sort(([a], [b]) => a.localeCompare(b, 'en'))
    .flatMap(([trackType, displays]) =>
      [...displays]
        .sort((a, b) => a.displayName.localeCompare(b.displayName, 'en'))
        .map(
          (d, i) =>
            `| ${i === 0 ? link(trackType) : ''} | ${link(d.displayName)} | ${d.viewType} |`,
        ),
    )
  return rewriteMarkerBlock(
    'DISPLAY_VIEW_TYPES',
    markdownTable(['Track type', 'Display type', 'Renders in'], rows),
  )
}

// A hand-written guide pulls in a type's `#gotcha` text with a marker pair:
//
//   <!-- BEGIN GENERATED GOTCHA PAFAdapter -->
//   <!-- END GENERATED GOTCHA PAFAdapter -->
//
// so the warning is authored once, at the definition site, and appears both on
// the generated config page and in the guide. Restating it by hand is how the
// query/target warning ended up phrased three different ways.
export function writeGotchaDocs(gotchasByConfig: Map<string, string[]>) {
  return rewriteGroupedMarkerBlocks('GOTCHA', (name, file) => {
    const gotchas = gotchasByConfig.get(name)
    if (!gotchas?.length) {
      throw new Error(
        `${file}: GOTCHA "${name}" has no #gotcha-tagged text on its #config`,
      )
    }
    return gotchas.map(g => `:::caution Gotcha\n\n${g}\n\n:::`).join('\n\n')
  }).changed
}
