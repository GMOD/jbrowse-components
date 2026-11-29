import { cachedSetup } from '@jbrowse/core/data_adapters/BaseAdapter'
import { createStatusFanOut } from '@jbrowse/core/util'
import { ObservableCreate } from '@jbrowse/core/util/rxjs'

import { ComparativeAdapterBase } from '../ComparativeAdapterBase.ts'
import { PifFile } from '../PifFile.ts'
import { panSNContig, panSNPrefixes } from '../pansn.ts'
import {
  assemblyByPanSNPrefix,
  assemblyForPanSNName,
  getOrCreate,
  makeIndexedSyntenyFeature,
  markReciprocalDuplicates,
  panSNInventory,
  panSNStarAnchor,
  resolvePanSNQuery,
  resolveCoarseTier,
  resolvePanSNPrefix,
  restatementContext,
  sideDraws,
} from '../util.ts'

import type { AlignedSide, PifLine } from '../util.ts'
import type { MultiGenomeIndexedPAFAdapterConfig } from './configSchema.ts'
import type { Feature } from '@jbrowse/core/util'
import type { Region } from '@jbrowse/core/util/types'
import type { ComparativeOptions } from '@jbrowse/synteny-core'

// A PIF row read as one all-vs-all side. make-pif already oriented the row to
// the perspective it is indexed under, so this is a rename rather than a
// reorientation — but it is what lets the shared `sideDraws` /
// `markReciprocalDuplicates` predicates see the same shape the in-memory adapter
// builds with orientPafRecord.
function pifSide(line: PifLine): AlignedSide {
  return {
    refName: line.indexedRefName,
    start: line.indexedStart,
    end: line.indexedEnd,
    mateRefName: line.mateName,
    mateStart: line.mateStart,
    mateEnd: line.mateEnd,
    strand: line.strand,
    anchorIsQuery: line.indexedName[0]?.toLowerCase() === 'q',
  }
}

export default class MultiGenomeIndexedPAFAdapter extends ComparativeAdapterBase<MultiGenomeIndexedPAFAdapterConfig> {
  private pif = new PifFile(this.config, this.pluginManager)

  freeResources() {
    this.pif.clearChunkCache()
  }
  // The distinct PanSN seqids (tier letter t/q/T/Q stripped, deduped across
  // tiers) grouped prefix -> contig -> seqids. Every seqid is filed under each
  // prefix it is addressable by (`grape` and `grape#1`), so a sample-level
  // assembly resolves to both haplotypes' seqids while a haplotype-resolved
  // pangenome — each haplotype loaded as its own assembly via
  // assemblyNameToPanSN — resolves to just its own. One contig therefore maps to
  // several seqids under a sample prefix and one under a haplotype prefix. Built
  // once rather than per query: a whole-genome pangenome has tens of thousands
  // of seqids, and getRefNames and every getFeatures call — one per band, per
  // region, per pan/zoom — would otherwise re-split and re-scan the entire
  // contig list.
  private seqIndex = cachedSetup({
    setup: async opts => {
      const names = await this.pif.refSeqNames(opts)
      const index = new Map<string, Map<string, string[]>>()
      for (const seq of new Set(names.map(n => n.slice(1)))) {
        const contig = panSNContig(seq)
        for (const prefix of panSNPrefixes(seq)) {
          const byContig = getOrCreate(
            index,
            prefix,
            () => new Map<string, string[]>(),
          )
          getOrCreate(byContig, contig, () => []).push(seq)
        }
      }
      return index
    },
  })

  async getHeader(opts?: ComparativeOptions) {
    const [info, names] = await Promise.all([
      this.pif.info(opts),
      this.pif.refSeqNames(opts),
    ])
    const side = (letter: string) =>
      names.filter(n => n.startsWith(letter)).map(n => n.slice(1))
    const anchorAssemblyName = panSNStarAnchor(
      assemblyByPanSNPrefix(this.config),
      side('t'),
      side('q'),
    )
    return anchorAssemblyName === undefined
      ? info
      : { ...info, anchorAssemblyName }
  }

  // What the file holds, for the message a query naming an unknown assembly
  // raises. The tier letter (t/q/T/Q) is not part of a name.
  private async inventory(opts?: ComparativeOptions) {
    const names = await this.pif.refSeqNames(opts)
    return panSNInventory(names.map(n => n.slice(1)))
  }

  async getRefNames(opts: ComparativeOptions = {}) {
    // Report every anchor-side contig present in the file. Unlike the in-memory
    // adapter this does not pre-cull contigs whose only mate is the same sample
    // (that needs a range scan); hasDataForRefName stays true and getFeatures
    // filters, so over-reporting a ref is harmless.
    const anchorPrefix = resolvePanSNPrefix(this.config, opts.assemblyName)
    const byContig =
      anchorPrefix === undefined
        ? undefined
        : (await this.seqIndex(opts)).get(anchorPrefix)
    return byContig === undefined ? [] : [...byContig.keys()]
  }

  getFeatures(query: Region, opts: ComparativeOptions = {}) {
    const { statusCallback, signal } = opts
    return ObservableCreate<Feature>(async observer => {
      const { start, end, refName: qref, assemblyName } = query
      const asmByPrefix = assemblyByPanSNPrefix(this.config)

      const coarse = resolveCoarseTier({
        hasCoarseTier: await this.pif.hasCoarseTier(opts),
        lodTier: opts.lodTier,
      })
      const meta = await this.pif.meta(opts)
      // The anchor is the PAF query side of some records and the target side of
      // others, so both perspectives (letters) of the chosen tier must be
      // queried and unioned.
      const letters = coarse ? ['Q', 'T'] : ['q', 't']

      // Resolve the anchor (assembly, refName) to its PanSN seqid(s); one contig
      // can map to several when the sample is multi-haplotype.
      //
      // Unlike the in-memory adapter this cannot go on to say "both ends are
      // present but nothing aligns them" (see noSuchPairError): that is a fact
      // about the rows, and the seqid list is all this has without a scan. The
      // make-pif warning covers the same ground at build time.
      const seqIndex = await this.seqIndex(opts)
      const { anchorPrefix, targetPrefix } = await resolvePanSNQuery({
        conf: this.config,
        assemblyName,
        targetAssemblyName: opts.targetAssemblyName,
        has: prefix => seqIndex.has(prefix),
        inventory: () => this.inventory(opts),
      })
      // The prefix is in the index, since that is what `has` just asked. A
      // prefix present but holding no such contig is ordinary — a contig with no
      // alignments — and is the only emptiness left that means nothing is wrong.
      const seqs = seqIndex.get(anchorPrefix)?.get(qref) ?? []

      // One slot per concurrent getLines: they run under one Promise.all and
      // would otherwise take turns overwriting the single status field, so the
      // bar would jump between seqids and blank as soon as the first finished.
      // Aggregated, a multi-haplotype anchor reads as one Σbytes bar.
      const slot = createStatusFanOut(statusCallback)
      // Collected rather than emitted from the read callbacks so the whole
      // result can be deduped in one pass, and so emission order is the file's
      // rather than the network's: the reads are a Promise.all over every
      // (seqid, letter) and which lands first varies run to run. fileOffset is a
      // virtual offset into the one file, so it totally orders the rows on its
      // own — the perspective letter is not part of the sort.
      const readRows = async (from: number, to: number) => {
        const rows: { fileOffset: number; line: PifLine; side: AlignedSide }[] =
          []
        await Promise.all(
          seqs.flatMap(seq =>
            letters.map(letter =>
              this.pif.readLines({
                seqid: letter + seq,
                start: from,
                end: to,
                statusCallback: slot(),
                signal,
                lineCallback: (parsed, fileOffset) => {
                  // One-vs-all draws every mate, including same-sample
                  // paralogy: make-pif's double-emit already keys each locus on
                  // its own contig, so viewing chr1 returns the chr1-anchored
                  // row and viewing chr2 the chr2-anchored row (distinct
                  // fileOffsets = distinct ids).
                  const side = pifSide(parsed)
                  if (sideDraws(side, anchorPrefix, targetPrefix)) {
                    rows.push({ fileOffset, line: parsed, side })
                  }
                },
              }),
            ),
          ),
        )
        rows.sort((a, b) => a.fileOffset - b.fileOffset)
        return rows
      }

      const rows = await readRows(start, end)

      // The dedupe's answer must not depend on where the view cut its blocks,
      // and over one block's rows alone it did — `restatementContext` states
      // why, and how far past the query the pass has to see. Usually not at all:
      // a query landing inside the alignments it returns gets its own range
      // back and reads once.
      const reach = restatementContext(
        rows.map(r => r.side),
        start,
        end,
      )
      const context =
        reach.start < start || reach.end > end
          ? await readRows(reach.start, reach.end)
          : rows
      // What the QUERY reaches, by the identity tabix already gave each row —
      // re-deriving it as an interval test would be a second spelling of the
      // index's own inclusion rule.
      const inQuery = new Set(rows.map(r => r.fileOffset))

      const duplicate = markReciprocalDuplicates(context.map(r => r.side))
      for (const [i, { fileOffset, line }] of context.entries()) {
        if (!duplicate[i] && inQuery.has(fileOffset)) {
          observer.next(
            makeIndexedSyntenyFeature({
              line,
              fileOffset,
              assemblyName,
              meta,
              refName: qref,
              mate: {
                // The mate (columns 6/8/9) is a full PanSN name, no tier
                // letter; split it into sample + contig.
                start: line.mateStart,
                end: line.mateEnd,
                refName: panSNContig(line.mateName),
                assemblyName: assemblyForPanSNName(asmByPrefix, line.mateName),
              },
            }),
          )
        }
      }

      observer.complete()
    })
  }
}
