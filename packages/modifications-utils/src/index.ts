export { modificationRegex, parseModHeader } from './consts.ts'
export {
  admitsSeveralCytosineContexts,
  cytosineContextBit,
  cytosineContextLevelOf,
  cytosineContextMask,
  matchesCytosineContext,
  matchesCytosineContextMask,
} from './cytosineContext.ts'
export type {
  CytosineContext,
  CytosineContextLevel,
  CytosineContexts,
} from './cytosineContext.ts'
export { detectSimplexModifications } from './detectSimplexModifications.ts'
export { forEachModRefPos } from './forEachModRefPos.ts'
export { getMethBins, isMethylationFillType } from './getMethBins.ts'
export type { MethBins, ParsedModData } from './getMethBins.ts'
export { getModPositions } from './getModPositions.ts'
export { getModTag } from './getModTag.ts'
export type { ModWithPositions } from './getModPositions.ts'
export { getModTypes, isSingleModType } from './getModTypes.ts'
export type { ModTypeHeader } from './getModTypes.ts'
export {
  getModProbabilities,
  getModProbabilityBytes,
  modProbAt,
} from './getModProbabilities.ts'
export { getTag, getTagAlt } from './getTagAlt.ts'
export type { TaggedFeature } from './getTagAlt.ts'
export type { ModificationType } from './types.ts'
