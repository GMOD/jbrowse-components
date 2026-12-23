import { ANNOTATION_TYPES, parseAnnotationLocus } from './annotationOverlay.ts'
import { isGenotype } from './rowGenotype.ts'
import { parseResidue } from './structureAnchor.ts'

import type { Annotation, AnnotationAnchor } from './annotationOverlay.ts'

const ANCHOR_KEYS = new Set(
  Object.keys({
    selector: 0,
    text: 0,
    graphNode: 0,
    feature: 0,
    row: 0,
    genotype: 0,
    score: 0,
    lane: 0,
    hLoc: 0,
    vLoc: 0,
    residue: 0,
    domain: 0,
    view: 0,
    trackId: 0,
    loc: 0,
    fracY: 0,
    alignX: 0,
    alignY: 0,
    dx: 0,
    dy: 0,
    fracX: 0,
  } satisfies Record<keyof AnnotationAnchor, 0>),
)

const ANNOTATION_KEYS = new Set(
  Object.keys({
    type: 0,
    entries: 0,
    from: 0,
    to: 0,
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    radius: 0,
    pad: 0,
    text: 0,
    color: 0,
    textColor: 0,
    background: 0,
    maxWidth: 0,
    textAlign: 0,
    leader: 0,
    fontSize: 0,
    strokeWidth: 0,
    fillOpacity: 0,
    anchor: 0,
    fromAnchor: 0,
    dx: 0,
    dy: 0,
  } satisfies Record<keyof Annotation, 0>),
)

const TEXT_ALIGNS = Object.keys({ start: 0, end: 0 } satisfies Record<
  NonNullable<Annotation['textAlign']>,
  0
>)
const ALIGN_XS = Object.keys({ left: 0, center: 0, right: 0 } satisfies Record<
  NonNullable<AnnotationAnchor['alignX']>,
  0
>)
const ALIGN_YS = Object.keys({ top: 0, center: 0, bottom: 0 } satisfies Record<
  NonNullable<AnnotationAnchor['alignY']>,
  0
>)

function choiceProblems(a: Annotation) {
  const check = (field: string, value: unknown, choices: string[]) =>
    value === undefined ||
    (typeof value === 'string' && choices.includes(value))
      ? []
      : [
          `${field} ${JSON.stringify(value)} is not one of ${choices.join(', ')}`,
        ]
  return [
    ...check('textAlign', a.textAlign, TEXT_ALIGNS),
    ...[a.anchor, a.fromAnchor].flatMap(anchor => [
      ...check('alignX', anchor?.alignX, ALIGN_XS),
      ...check('alignY', anchor?.alignY, ALIGN_YS),
    ]),
  ]
}

function unknownAnchorKeys(a: Annotation) {
  return [a.anchor, a.fromAnchor].flatMap(anchor =>
    Object.keys(anchor ?? {}).filter(k => !ANCHOR_KEYS.has(k)),
  )
}

function thrown(check: () => unknown) {
  try {
    check()
    return undefined
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

function genotypeProblem(genotype: string | string[]) {
  const wrong = [genotype].flat().filter(g => !isGenotype(g))
  return wrong.length > 0 || genotype.length === 0
    ? `genotype ${JSON.stringify(genotype)} is not a genotype such as 0/1, 1 or ./.`
    : undefined
}

// what parses only once the page has drawn, checked here instead
function anchorProblem({
  loc,
  residue,
  feature,
  row,
  genotype,
  score,
  fracY,
  lane,
  trackId,
}: AnnotationAnchor) {
  if (score !== undefined) {
    const problem = !Number.isFinite(score)
      ? `score ${JSON.stringify(score)} is not a number`
      : trackId === undefined || loc === undefined
        ? 'a score is looked up on a track at a loc, so it needs both'
        : fracY === undefined
          ? undefined
          : 'a score already names a height, so it takes no fracY'
    if (problem) {
      return problem
    }
  }
  if (genotype !== undefined) {
    const problem =
      row === undefined || loc === undefined
        ? 'a genotype is checked where a row and a loc meet, so it needs both'
        : genotypeProblem(genotype)
    if (problem) {
      return problem
    }
  }
  return feature !== undefined && trackId === undefined
    ? `a feature anchor needs the trackId of the track that drew "${feature}"`
    : row !== undefined && trackId === undefined
      ? `a row anchor needs the trackId of the track that drew row "${row}"`
      : lane !== undefined && trackId === undefined
        ? `a lane anchor needs the trackId of the multi-way synteny track that drew lane "${lane}"`
        : ((loc === undefined
            ? undefined
            : thrown(() => parseAnnotationLocus(loc))) ??
          (residue === undefined
            ? undefined
            : thrown(() => parseResidue(residue))))
}

const anchorProblems = (a: Annotation) =>
  [a.anchor, a.fromAnchor].flatMap(anchor => {
    const problem = anchor && anchorProblem(anchor)
    return problem ? [problem] : []
  })

const isNumber = (n: unknown) => typeof n === 'number' && Number.isFinite(n)

function missing(a: Annotation) {
  const placed = !!a.anchor || (isNumber(a.x) && isNumber(a.y))
  switch (a.type) {
    case 'arrow': {
      const head = !!a.anchor || (isNumber(a.to?.x) && isNumber(a.to?.y))
      const tail =
        !!a.fromAnchor || (isNumber(a.from?.x) && isNumber(a.from?.y))
      return head && tail
        ? undefined
        : 'an arrow needs a head and a tail, each an anchor or an x and y'
    }
    case 'box':
      return !!a.anchor || (placed && isNumber(a.width) && isNumber(a.height))
        ? undefined
        : 'a box needs an anchor or x, y, width and height'
    case 'circle':
      return placed ? undefined : 'a circle needs an anchor or x and y'
    case 'text':
      return a.text && placed
        ? undefined
        : 'a text needs text and an anchor or x and y'
    case 'legend':
      return a.entries?.length && placed
        ? undefined
        : 'a legend needs entries and an anchor or x and y'
    case 'trapezoid':
      return a.anchor && a.fromAnchor
        ? undefined
        : 'a trapezoid needs both anchor and fromAnchor'
    default:
      return `type "${a.type as string}" is not one of ${ANNOTATION_TYPES.join(', ')}`
  }
}

/**
 * Throw for each callout the overlay would draw nothing for, or draw at the
 * page origin, so a spec fails before a browser launches rather than shipping a
 * figure with the callout missing.
 */
export function assertValidAnnotations(annotations: Annotation[]) {
  const problems = (annotations as (Annotation | null)[]).flatMap((a, i) => {
    const unknown = a ? Object.keys(a).filter(k => !ANNOTATION_KEYS.has(k)) : []
    const unknownAnchor = a ? unknownAnchorKeys(a) : []
    const malformed = a ? [...choiceProblems(a), ...anchorProblems(a)] : []
    const why =
      unknown.length > 0
        ? `key(s) ${unknown.join(', ')} not recognized; the keys are ${[...ANNOTATION_KEYS].join(', ')}`
        : unknownAnchor.length > 0
          ? `anchor key(s) ${unknownAnchor.join(', ')} not recognized; the keys are ${[...ANCHOR_KEYS].join(', ')}`
          : malformed.length > 0
            ? malformed.join('; ')
            : a
              ? missing(a)
              : 'a callout must be an object'
    return why ? [`annotation ${i}: ${why}`] : []
  })
  if (problems.length > 0) {
    throw new Error(`invalid annotations: ${problems.join('; ')}`)
  }
}
