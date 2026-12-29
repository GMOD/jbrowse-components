import type { LabelKinds } from '../RenderFeatureDataRPC/rpcTypes.ts'
import type { FitStage } from './fitLadder.ts'
import type { LabelRoomFactors } from './layoutInputs.ts'

// Relative to the labels the full stack would draw, so a rung dropping
// descriptions nobody turned on, or no feature has, drops nothing.
export interface FitDrops {
  names: 'none' | 'some' | 'all'
  descriptions: 'none' | 'some' | 'all'
  subfeatureLabels: boolean
  squeezePct: number | undefined
}

export function fitDrops(
  stage: Pick<
    FitStage,
    | 'level'
    | 'scale'
    | 'bodyScale'
    | 'showLabels'
    | 'showDescriptions'
    | 'dropBelowLabelRows'
  >,
  // The kinds the full stack draws for a feature on screen.
  wanted: LabelKinds,
  // Factor 0 drops no name and the rung reaches it legitimately, since the
  // unseeded pack can fit where the seeded `labels` pack did not; any factor
  // above 0 means at least one name went.
  decimated: LabelRoomFactors | undefined,
  // A pile folded onto one row keeps one name at any factor.
  foldedNames: boolean,
  descriptionRoomFactor: number | undefined,
): FitDrops {
  const names = !wanted.name
    ? 'none'
    : !stage.showLabels
      ? 'all'
      : stage.level === 'decimated' &&
          (foldedNames ||
            (decimated?.labelRoomFactor ?? 0) > 0 ||
            (decimated?.geneLabelRoomFactor ?? 0) > 0)
        ? 'some'
        : 'none'
  const descriptions = !wanted.description
    ? 'none'
    : !stage.showDescriptions
      ? 'all'
      : (descriptionRoomFactor ?? 0) > 0
        ? 'some'
        : 'none'
  const pct = Math.round(stage.scale * stage.bodyScale * 100)
  return {
    names,
    descriptions,
    subfeatureLabels: wanted.subfeature && stage.dropBelowLabelRows,
    squeezePct: pct < 100 ? pct : undefined,
  }
}

function hiddenKinds({ names, descriptions, subfeatureLabels }: FitDrops) {
  const kind = (drop: 'none' | 'some' | 'all', label: string) =>
    drop === 'none' ? undefined : drop === 'some' ? `some ${label}` : label
  return [
    kind(names, 'names'),
    kind(descriptions, 'descriptions'),
    subfeatureLabels ? 'subfeature labels' : undefined,
  ]
    .filter(Boolean)
    .join(' + ')
}

// No " — " inside: that is the tooltip's own segment separator.
export function fitLadderNote(drops: FitDrops) {
  const hidden = hiddenKinds(drops)
  const parts = [
    hidden ? `${hidden} hidden` : undefined,
    drops.squeezePct === undefined
      ? undefined
      : `squeezed to ${drops.squeezePct}%`,
  ].filter(Boolean)
  return parts.length ? parts.join(', ') : undefined
}

// The note on each label checkbox the ladder is not honouring. Subfeature
// labels are their own radio, so their drop is surfaced only in the
// track-sizing note.
export function labelFitHints({ names, descriptions }: FitDrops) {
  const hints = {
    none: undefined,
    some: 'some hidden to fit',
    all: 'hidden to fit',
  }
  return { names: hints[names], descriptions: hints[descriptions] }
}
