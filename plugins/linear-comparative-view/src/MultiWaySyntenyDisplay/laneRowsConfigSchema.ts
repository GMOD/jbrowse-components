import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { stringList } from '@jbrowse/display-kit/rowArrangementConfigSchema'
import { types } from '@jbrowse/mobx-state-tree'

import { LANE_ROWS_SETTINGS } from './copyLane.ts'

/**
 * #config LaneRows
 * #category display
 * The multi-way synteny display's `rows`: a lane per genome, or with `field:
 * 'refName'` a lane per copy of the anchor window a genome holds. It is the
 * arrangement a reader gives the lanes, by name, and writing it changes only
 * the members stated. `sort` lists the lanes that stack first, in order, the
 * rest following densest-first so a ribbon chain through adjacent lanes is
 * cut as late as possible; among copy lanes the anchor's assembly named in
 * it stacks the anchor at that place, where otherwise it stacks first. `kept` names the
 * lanes drawn, empty drawing every lane, or past eight lanes that do not fit
 * the height, those that fit it unscrolled with a notice counting the rest.
 * Lanes whose ribbons join neighbours, an alignment's that is not a star or
 * haplotypes read off a graph, follow by structure instead, so lanes whose deletions and
 * insertions against the anchor match sit together, in an order worked out
 * once per window: a graph's below any lanes `sort` pins, an alignment's
 * only while `sort` pins none. Lanes take no tree and no groups: grouping
 * lanes by phenotype was declined, so write that order into `sort`. A string
 * is the field.
 *
 * #example
 * ```js
 * {
 *   type: 'MultiWaySyntenyDisplay',
 *   rows: {
 *     sort: ['GCF_000346465.2', 'poplar'],
 *     kept: ['GCF_000346465.2', 'poplar', 'citrus'],
 *     colors: { poplar: '#1b9e77' },
 *   },
 * }
 * ```
 * ```js
 * {
 *   type: 'MultiWaySyntenyDisplay',
 *   rows: { field: 'refName', sort: ['{grape}chr9', 'peach', '{grape}chr11'] },
 * }
 * ```
 * ```js
 * { type: 'MultiWaySyntenyDisplay', rows: 'refName' }
 * ```
 */
export const laneRowsConfigSchema = ConfigurationSchema(
  'LaneRows',
  {
    /**
     * #slot field
     * What one lane is: `assembly`, a lane per genome drawing the contig that
     * best explains the window, or `refName`, a lane per contig of a genome
     * holding a copy of the window, a polyploid's homoeologs or an old
     * duplication's ohnologs, each read against the anchor alone. A copy lane
     * is named as a locstring names a contig with its assembly,
     * `{grape}chr9`, and answers to its genome's name: a `labels` or
     * `colors` entry naming the genome reaches each of its copies, a `kept`
     * one keeps each copy unless `kept` names one of them, and a `sort` one
     * places the copies no other entry names. With genome lanes a copy named
     * in `kept` or `sort` stands for its genome, so switching keeps both. A
     * contig holding under a tenth of its genome's heaviest contig's evidence
     * draws no lane unless `kept` names it. The anchor's own contig draws no
     * lane; its genome's other contigs draw as copies. `piece` draws a lane
     * per stretch of a contig the window places, stretches a window apart
     * drawn apart and one record's never, with no floor, so a haplotype in
     * several pieces draws every one; a piece lane is named after its contig
     * with the first base its piece places when it first draws,
     * `{HG00097.1}CM094061.1[21912395]`, keeps that name while a pan or zoom
     * moves its ends, and answers to its genome's name as a copy lane does.
     * A `kept` piece no lane holds stands for its contig's pieces. `auto` draws piece lanes where
     * the source's header declares haplotype lanes, copy lanes where the
     * track's `assemblyNames` name at most one genome besides the anchor, and
     * genome lanes across more.
     */
    field: {
      type: 'stringEnum',
      model: types.enumeration('LaneRowsField', [...LANE_ROWS_SETTINGS]),
      defaultValue: 'auto',
      description:
        "what one lane is: 'assembly', a lane per genome, 'refName', a lane per contig holding a copy of the window, named '{<assembly>}<refName>' and answering to its genome's name, or 'piece', a lane per stretch of a contig the window places, named '{<assembly>}<refName>[<first base>]'; 'auto' draws 'piece' where the source's header declares haplotype lanes, 'refName' where the track names at most one genome besides the anchor, else 'assembly'",
    },
    /**
     * #slot sort
     * The lanes that stack first, by name, in this order; the rest follow
     * densest-first, or beside the lane most alike where a graph joins
     * neighbouring lanes. Empty, an alignment joining neighbouring lanes
     * stacks each beside the lane most alike. Among copy lanes, the anchor's
     * assembly named here stacks the anchor at that place.
     */
    sort: {
      type: 'stringArray',
      defaultValue: [],
      description:
        "the lanes that stack first, by name, in this order; the rest follow densest-first, or beside the lane most alike where a graph joins neighbouring lanes; empty, an alignment joining neighbouring lanes stacks each beside the lane most alike; among copy lanes the anchor's assembly named here stacks the anchor there",
    },
    /**
     * #slot labels
     * A label drawn for a lane in place of its name, by lane
     * name. Where the lane labels draw is `labels.lanes`.
     */
    labels: {
      type: 'stringMap',
      defaultValue: {},
      description:
        'a label drawn for a lane in place of its name, by lane name; labels.lanes says where lane labels draw',
    },
    /**
     * #slot colors
     * A color pinned on a lane, by lane name, the anchor's included, over
     * the color its source declares for it: ggplot2's
     * `scale_*_manual(values = c(name = ...))`. It draws as a bar beside the
     * lane's label; a lane with neither draws none. A lane menu's Color...
     * writes it.
     */
    colors: {
      type: 'stringMap',
      defaultValue: {},
      description:
        "a color pinned on a lane, by lane name, the anchor's included, over the color its source declares; drawn as a bar beside the lane's label",
    },
    /**
     * #slot spans
     * The stretch of its contig a lane draws, by lane name, the anchor's
     * included: a locstring, 1-based, `[rev]` drawing a mate lane reversed; a
     * contig alias reads as its canonical name once the lane's assembly
     * loads. A lane with a span starts where the anchor's span starts (at the
     * displayed region's start where the anchor has none) and draws at the
     * anchor's bp per px, so the rows scroll and zoom as one sheet and compare
     * in length by eye. In a reversed view the whole sheet mirrors: the rows
     * line up at the anchor span's start, on the right, and run leftward. It
     * draws only its span, line, genes and ribbons alike, the line also cut
     * to its contig, and it draws a row whether or not a record places it.
     * Only the records say what matches what: the lane opens no hole, its
     * header states its span and no change against the anchor, and votes,
     * pins and freezing leave it where it is. The track's notices name a
     * value that does not read, a `[rev]` on the anchor (the view sets its
     * orientation), a lane name nothing answers to, a contig the lane's
     * assembly lacks, a span past its contig's end, and an anchor span the
     * view does not show.
     */
    spans: {
      type: 'stringMap',
      defaultValue: {},
      description:
        "the stretch of its contig a lane draws, by lane name, the anchor's included, as a locstring with [rev] for a reversed mate row: the lane starts where the anchor's span starts (on the right in a reversed view, where the sheet mirrors), draws at the anchor's bp per px and only its span, and opens no hole and states no change",
    },
    /**
     * #slot kept
     * The lanes drawn, by lane name: it selects rather than narrows,
     * replacing the track's lanes and able to add a lane the track does not
     * configure. Empty draws the track's lanes, or every lane where it
     * configures none; past eight lanes that do not fit the height at the
     * floor pitch, it draws as many as fit unscrolled, more where more fit at
     * twice that pitch, taken from `spans`, then `sort`, then the lanes the
     * source declares, then the track's, and a notice under the stack counts the
     * rest and opens the lane picker.
     */
    kept: {
      type: 'stringArray',
      defaultValue: [],
      description:
        "the lanes drawn, by lane name, selecting rather than narrowing: it replaces the track's lanes and can add one; empty draws the track's lanes, or every lane; past eight lanes that do not fit the height at the floor pitch, as many as fit unscrolled, taken from sort, then the declared lanes, then the track's, with a notice counting the rest",
    },
  },
  {
    shorthand: 'field',
    writes: 'members',
    closed: true,
    plot: true,
    preProcessSnapshot: snap => ({
      ...snap,
      ...stringList(snap, 'sort', 'rows'),
      ...stringList(snap, 'kept', 'rows'),
    }),
  },
)
