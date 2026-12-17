import type { ResolvedSpan } from '../LinearSyntenyRPC/resolveAlignmentSpan.ts'
import type { FollowPiece } from './followWindowMapping.ts'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

export interface FollowHost {
  followSynteny: boolean
  followAnchorIndex: number
  setFollowAnchorIndex: (idx: number) => void
}

export interface FollowAnchorHost extends IStateTreeNode, FollowHost {
  views: readonly unknown[]
}

// a level that refused its multi-contig answer: the anchor region the rows
// follow, and the ones whose answers are off screen. It only reports: one that
// navigated was declined, since a control moving a followed row fights the
// follow.
export interface FollowPartialReport {
  following: string
  elsewhere: string[]
}

// a level whose window aligns to pieces of one contig too far apart to show at
// once: the piece the row shows, and the others
export interface FollowSplitReport {
  following: ResolvedSpan
  elsewhere: Pick<FollowPiece, 'anchor' | 'mate'>[]
}

// written by the settle and read only by the header
export interface FollowReport {
  // nothing loaded covers the anchor's window, so the other rows are holding
  unaligned: boolean
  // a row was placed proportionally rather than by a CIGAR walk
  approximate: boolean
  // a level between two rows has no synteny track to follow by at all
  noSyntenyTrack: boolean
  partial: FollowPartialReport | undefined
  split: FollowSplitReport | undefined
}

export const EMPTY_FOLLOW_REPORT: FollowReport = {
  unaligned: false,
  approximate: false,
  noSyntenyTrack: false,
  partial: undefined,
  split: undefined,
}
