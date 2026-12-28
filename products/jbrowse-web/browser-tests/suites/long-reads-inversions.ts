import { lgvSnapshotTest } from '../suiteHelpers.ts'

import type { TestSuite } from '../types.ts'

const pileup = 'pileup-display'

const suite: TestSuite = {
  name: 'Long Reads and Inversions',
  tests: [
    lgvSnapshotTest({
      name: 'long reads BAM rendering',
      snapshot: 'long-reads-bam',
      loc: 'ctgA:1-10000',
      tracks: ['volvox-long-reads-bam'],
      displayTestId: pileup,
    }),
    lgvSnapshotTest({
      name: 'long reads CRAM rendering',
      snapshot: 'long-reads-cram',
      loc: 'ctgA:1-10000',
      tracks: ['volvox-long-reads-cram'],
      displayTestId: pileup,
    }),
    lgvSnapshotTest({
      name: 'simple inversion BAM rendering',
      snapshot: 'inversion-simple-bam',
      loc: 'ctgA:1-50000',
      tracks: ['volvox-simple-inv.bam'],
      displayTestId: pileup,
    }),
    lgvSnapshotTest({
      name: 'simple inversion CRAM rendering',
      snapshot: 'inversion-simple-cram',
      loc: 'ctgA:1-50000',
      tracks: ['volvox-simple-inv.cram'],
      displayTestId: pileup,
    }),
    lgvSnapshotTest({
      name: 'inversion with indels rendering',
      snapshot: 'inversion-indels',
      loc: 'ctgA:1-50000',
      tracks: ['volvox_inv_indels'],
    }),
    lgvSnapshotTest({
      name: 'inversion pbsim simulation rendering',
      snapshot: 'inversion-pbsim',
      loc: 'ctgA:1-50000',
      tracks: ['volvox-inv-pbsim'],
      displayTestId: pileup,
    }),
    lgvSnapshotTest({
      name: 'inversion pbsim with linked reads and arcs',
      snapshot: 'inversion-pbsim-linked',
      loc: 'ctgA:1-50000',
      tracks: [
        {
          trackId: 'volvox-inv-pbsim',
          displaySnapshot: {
            pileup: { connectors: { show: true } },
            readConnections: { show: true },
          },
        },
      ],
      displayTestId: pileup,
    }),
    lgvSnapshotTest({
      name: 'simple inversion BAM with linked reads and arcs',
      snapshot: 'inversion-simple-bam-linked',
      loc: 'ctgA:1-50000',
      tracks: [
        {
          trackId: 'volvox-simple-inv.bam',
          displaySnapshot: {
            pileup: { connectors: { show: true } },
            readConnections: { show: true },
          },
        },
      ],
      displayTestId: pileup,
    }),
    lgvSnapshotTest({
      name: 'inversion paired BAM coverage-only',
      snapshot: 'inversion-paired-coverage',
      loc: 'ctgA:1-50000',
      tracks: [
        {
          trackId: 'volvox-simple-inv-paired.bam',
          displaySnapshot: {
            height: 45,
            coverage: { show: true, height: 45 },
            pileup: { show: false },
          },
        },
      ],
      displayTestId: pileup,
    }),
    lgvSnapshotTest({
      name: 'inversion pbsim coverage-only',
      snapshot: 'inversion-pbsim-coverage',
      loc: 'ctgA:1-50000',
      tracks: [
        {
          trackId: 'volvox-inv-pbsim',
          displaySnapshot: {
            height: 45,
            coverage: { show: true, height: 45 },
            pileup: { show: false },
            junctions: { show: false },
          },
        },
      ],
      displayTestId: pileup,
    }),
    lgvSnapshotTest({
      name: 'simple inversion paired BAM read cloud',
      snapshot: 'inversion-paired-cloud',
      loc: 'ctgA:1-50000',
      tracks: [
        {
          trackId: 'volvox-simple-inv-paired.bam',
          displaySnapshot: {
            readConnections: { show: true, mark: 'rule' },
            encoding: { color: { field: 'insertSizeAndOrientation' } },
          },
        },
      ],
      displayTestId: pileup,
    }),
  ],
}

export default suite
