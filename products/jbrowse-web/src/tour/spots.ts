import {
  drawAnnotationOverlay,
  parseAnnotationLocus,
} from '@jbrowse/capture/annotationOverlay'

import type { TourAnchor, TourStep } from './tour.ts'
import type { PayloadAnnotation } from '@jbrowse/capture/annotationOverlay'

// The tour's own card quotes the labels it asks for, so a text lookup has to
// look past it.
export const TOUR_ROOT_ID = 'jbrowse-tour'

export interface Spot {
  x: number
  y: number
  left: number
  top: number
  width: number
  height: number
}

// The same resolution a figure's callout and a filmed click get, so a ring
// lands where the video's cursor went.
function resolve({ band: _band, ...anchor }: TourAnchor) {
  const probe: PayloadAnnotation = {
    type: 'circle',
    anchor: {
      ...anchor,
      region: anchor.loc ? parseAnnotationLocus(anchor.loc, true) : undefined,
    },
  }
  const target = drawAnnotationOverlay([probe], TOUR_ROOT_ID, false).targets[0]
  return target ? { x: target.x, y: target.y, ...target.rect } : undefined
}

// The first match that is on screen: a data grid keeps zero-size cells of the
// same selector ahead of the one the reader sees. With `text`, the match also
// has to carry it, which is how a tour names one button among several.
function visibleMatch(selector: string, text?: string) {
  const want = text?.trim().toLowerCase()
  return [...document.querySelectorAll(selector)].find(el => {
    const rect = el.getBoundingClientRect()
    return (
      rect.width > 0 &&
      rect.height > 0 &&
      !el.closest(`#${TOUR_ROOT_ID}`) &&
      (want === undefined || el.textContent.toLowerCase().includes(want))
    )
  })
}

function selectorSpot(selector: string, text?: string): Spot | undefined {
  const rect = visibleMatch(selector, text)?.getBoundingClientRect()
  return rect
    ? {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
      }
    : undefined
}

function anchorSpot(anchor: TourAnchor): Spot | undefined {
  try {
    const at =
      anchor.selector !== undefined && anchor.view === undefined
        ? selectorSpot(anchor.selector, anchor.text)
        : resolve(anchor)
    const strip =
      anchor.band === undefined
        ? undefined
        : resolve({ selector: anchor.band, view: anchor.view ?? 0 })
    return anchor.band === undefined
      ? at
      : at && strip
        ? {
            x: at.x,
            y: strip.top + (anchor.fracY ?? 0.5) * strip.height,
            left: at.x,
            top: strip.top,
            width: 0,
            height: strip.height,
          }
        : undefined
  } catch {
    return undefined
  }
}

// Where a step's targets are on screen now: none for a key press or a target
// not yet drawn, two for a drag.
export function stepSpots(step: TourStep) {
  const anchors =
    step.type === 'press'
      ? []
      : step.type === 'drag'
        ? [step.fromAnchor, step.toAnchor]
        : [step.anchor ?? { selector: step.selector, text: step.text }]
  const spots = anchors.map(anchorSpot).filter(spot => spot !== undefined)
  return spots.length === anchors.length ? spots : []
}

export function spotHolds(
  spot: Spot | undefined,
  point: { clientX: number; clientY: number },
  pad = 8,
) {
  return (
    !!spot &&
    point.clientX >= spot.left - pad &&
    point.clientX <= spot.left + spot.width + pad &&
    point.clientY >= spot.top - pad &&
    point.clientY <= spot.top + spot.height + pad
  )
}

// What the control a selector names calls itself, for the instruction line.
function controlLabel(selector: string) {
  try {
    const el = visibleMatch(selector)
    const label =
      el?.getAttribute('aria-label') ??
      el?.getAttribute('title') ??
      el?.textContent.trim()
    return label && label.length <= 40 ? label : undefined
  } catch {
    return undefined
  }
}

const VERB = {
  click: 'Click',
  rightclick: 'Right-click',
  hover: 'Point at',
}

// A value the card shows as a block to copy and paste, not to retype.
export const isLong = (value: string) =>
  value.length > 40 || value.includes('\n')

// What an end of a drag is called: the locus, the label or the control it
// names, so the line says what is being dragged where.
function anchorName(anchor: TourAnchor) {
  const label =
    anchor.text ?? (anchor.selector ? controlLabel(anchor.selector) : undefined)
  return anchor.loc ?? (label ? `“${label}”` : undefined)
}

// "Ringed", since "highlighted" is a JBrowse feature a tour can be about.
export function instructionFor(step: TourStep) {
  if (step.type === 'press') {
    return `Press ${step.key}`
  } else if (step.type === 'drag') {
    const from = anchorName(step.fromAnchor)
    const to = anchorName(step.toAnchor)
    const where =
      step.fromAnchor.band === undefined ? '' : ' along the ringed strip'
    return `Drag${where} from ${from ?? 'the first marker'} to ${to ?? 'the second'}`
  } else {
    const label =
      step.text ?? (step.selector ? controlLabel(step.selector) : undefined)
    const named = label
      ? `“${label}”`
      : step.anchor?.loc
        ? `at ${step.anchor.loc}`
        : 'the ringed control'
    const field = label ? named : 'the ringed field'
    return step.type === 'type'
      ? isLong(step.value)
        ? `Replace the text in ${field} with this`
        : `Type “${step.value}” into ${field}`
      : `${VERB[step.type]} ${named}`
  }
}
