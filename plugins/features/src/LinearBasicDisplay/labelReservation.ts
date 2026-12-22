import { upperBound } from '@jbrowse/core/util/binarySearch'

import {
  LABEL_PADDING_PX,
  renderedTextWidth,
} from '../RenderFeatureDataRPC/constants.ts'

import type {
  FeatureDataResult,
  FeatureLabelData,
} from '../RenderFeatureDataRPC/rpcTypes.ts'
import type { LabelDecimation } from './layoutInputs.ts'

// Keyed on the room the overhang can use (the gap to the neighbour's edge),
// not box width alone, so an isolated feature keeps its name however narrow.
// `roomFactor` is not bounded below by 1: the packer always reserves the full
// name width, so a kept-but-crowded name drops a row rather than overlapping.
// An infinite factor keeps no name, an isolated one's included.
export function keepFeatureLabel(
  labelDecimation: LabelDecimation,
  availableRoomPx: number,
  nameWidthPx: number,
  pinned: boolean,
  roomFactor: number,
) {
  return (
    labelDecimation === 'all' ||
    pinned ||
    (roomFactor < Infinity && availableRoomPx >= nameWidthPx * roomFactor)
  )
}

// Each named feature among `measureIds`, and whether it is a gene.
export function namedFeatureIsGene(
  regions: Iterable<FeatureDataResult>,
  measureIds?: ReadonlySet<string>,
) {
  const named = new Map<string, boolean>()
  for (const data of regions) {
    const geneIds = new Set<string>()
    for (const item of data.flatbushItems) {
      if (item.gene) {
        geneIds.add(item.featureId)
      }
    }
    for (const labelData of data.floatingLabelsData.values()) {
      const id = labelData.parentFeatureId ?? labelData.featureId
      if (labelData.nameLabel && (!measureIds || measureIds.has(id))) {
        named.set(id, geneIds.has(id))
      }
    }
  }
  return named
}

// Which of the decimation's two tiers, gene names and the rest, hold a name
// among `measureIds`.
export function namedLabelTiers(
  regions: Iterable<FeatureDataResult>,
  measureIds?: ReadonlySet<string>,
) {
  const isGene = new Set(namedFeatureIsGene(regions, measureIds).values())
  return { gene: isGene.has(true), other: isGene.has(false) }
}

// The padding is a fixed gap, added after the scale rather than scaled with
// the text.
export function paddedLabelWidthPx(
  label: { textWidth: number } | undefined,
  labelFontPx: number,
) {
  // Font 0 is the `bare` rung's sentinel: no text draws, so no width, padding
  // included, may be reserved.
  return label && label.textWidth > 0 && labelFontPx > 0
    ? renderedTextWidth(label.textWidth, labelFontPx) + LABEL_PADDING_PX
    : 0
}

export interface LabelWidths {
  name: number
  description: number
}

export function renderedLabelWidths(
  labelData: FeatureLabelData,
  showLabels: boolean,
  showDescriptions: boolean,
  labelFontPx: number,
): LabelWidths {
  return {
    // The isoform badge shares this row but depends on the count being
    // probed, so `trimPreparedRun` adds its width per count.
    name: showLabels ? paddedLabelWidthPx(labelData.nameLabel, labelFontPx) : 0,
    description: showDescriptions
      ? paddedLabelWidthPx(labelData.descriptionLabel, labelFontPx)
      : 0,
  }
}

// Widest across every isoform, including ones a trim then drops: preparation
// runs once per pack and the trim once per count, so the probe and the commit
// are conservative identically.
export function widerLabelWidths(a: LabelWidths, b: LabelWidths): LabelWidths {
  return {
    name: Math.max(a.name, b.name),
    description: Math.max(a.description, b.description),
  }
}

// A collapsed box reserves no horizontal room, so a labeled feature must
// stack instead of piling onto row 0.
export function anyLabelRenders(widths: LabelWidths) {
  return widths.name > 0 || widths.description > 0
}

export function keptOverhangWidthPx(
  widths: LabelWidths,
  keepName: boolean,
  keepDescription: boolean,
) {
  return Math.max(
    keepName ? widths.name : 0,
    keepDescription ? widths.description : 0,
  )
}

interface RoomSpan {
  startBp: number
  endBp: number
  gene?: boolean
}

export function outranks(a: RoomSpan, b: RoomSpan) {
  return a.gene !== b.gene
    ? !!a.gene
    : a.endBp - a.startBp > b.endBp - b.startBp
}

// The widest room a pile leader reads, as a multiple of its name width. Its
// name sits on the pile, so it usually costs height, and past this factor it
// goes before a lone feature's name, which usually costs none.
export const PILE_LEADER_MAX_ROOM_FACTOR = 8

// Features sharing the edge a name starts at form a pile, and only its leader
// (a named gene, else the longest named member) reads the gap past the pile;
// the rest read none, so the pile thins to one name before that name is at
// risk. `along` is how far along the drawn axis that edge sits, in the
// direction names run, and `nextAlong` where the next run draws its first
// feature.
export function labelOverhangRoomPx<F extends RoomSpan>(
  features: Map<string, F>,
  bpPerPx: number,
  along: (f: F) => number,
  nextAlong: number,
  nameWidthPx: (id: string) => number,
) {
  const edges = [...features.values()].map(along).sort((a, b) => a - b)
  const piles = new Map<number, { id: string; f: F; size: number }>()
  for (const [id, f] of features) {
    if (nameWidthPx(id) > 0) {
      const pile = piles.get(along(f))
      if (!pile) {
        piles.set(along(f), { id, f, size: 1 })
      } else {
        pile.size++
        if (outranks(f, pile.f)) {
          pile.id = id
          pile.f = f
        }
      }
    }
  }
  const room = new Map<string, number>()
  for (const [edge, { id, size }] of piles) {
    const gapPx =
      ((edges[upperBound(edges, edge)] ?? nextAlong) - edge) / bpPerPx
    room.set(
      id,
      size > 1
        ? Math.min(gapPx, nameWidthPx(id) * PILE_LEADER_MAX_ROOM_FACTOR)
        : gapPx,
    )
  }
  return room
}
