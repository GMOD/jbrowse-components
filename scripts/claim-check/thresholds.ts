// Every number this checker judges data by that the data did not give it. They
// are this checker's own choices, and a reason resting on one names it.

/**
 * How many times over, or under, an author's cutoff a value has to be to count
 * as past it. Nearer than that the cutoff decided the row and not the data: a
 * doubling is within what read depth does to a pseudobulk of a few hundred
 * cells.
 */
export const CUTOFF_STEP = 2

/**
 * The share of one length that another has to cover to speak for it: most of it.
 * It is asked of a feature crossing the window's edge, over the shorter of the
 * two; of a row said to lack what another holds, over the bases that one holds
 * it on and those of its peak; of two rows put in order, over the bases of the
 * longer; and of the places a value rests on, over the window.
 */
export const LEAST_SHARE = 0.5

/**
 * The fewest places, apart from each other, that a value rests on where they
 * cover less than `LEAST_SHARE` of the window: one or two sites are those
 * sites' values and not the window's. From the first to the last they span
 * `LEAST_SHARE` of it.
 */
export const LEAST_PLACES = 3

/**
 * The least gap, as a share of the larger, for one mean to be above another.
 * Adding the same numbers in another order moves the last of a double's 16
 * digits, and no track states a value to 9.
 */
export const LEAST_GAP = 1e-9
