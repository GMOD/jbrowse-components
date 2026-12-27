import Plugin from '@jbrowse/core/Plugin'
import PluginManager from '@jbrowse/core/PluginManager'
import ViewType from '@jbrowse/core/pluggableElementTypes/ViewType'
import { addAdapterGuesser } from '@jbrowse/core/util'
import { types } from '@jbrowse/mobx-state-tree'
import Alignments from '@jbrowse/plugin-alignments'
import Hic from '@jbrowse/plugin-hic'
import Variants from '@jbrowse/plugin-variants'

import stateModelFactory from './model.ts'

function standardInitializer(extraPlugins: Plugin[] = []) {
  const pluginManager = new PluginManager([
    new FakeViewPlugin(),
    new Alignments(),
    new Variants(),
    new Hic(),
    ...extraPlugins,
  ])
  pluginManager.createPluggableElements()
  pluginManager.configure()

  const SessionModel = types
    .model({
      view: FakeViewModel,
      widget: stateModelFactory(pluginManager),
    })
    .volatile(() => ({
      rpcManager: {},
      configuration: {},
    }))

  // assemblyNames is defined on the view, which is done in LGV for example
  // this is really just used for convenience to automatically fill in the
  // assembly field in the form
  return SessionModel.create(
    {
      view: {
        id: 'testing',
        type: 'FakeView',
        assemblyNames: ['volvox'],
      },
      widget: {
        type: 'AddTrackWidget',
        view: 'testing',
      },
    },
    { pluginManager },
  )
}

const FakeViewModel = types.model('FakeView', {
  id: types.identifier,
  type: types.literal('FakeView'),
  assemblyNames: types.maybe(types.array(types.string)),
})

// register a true fake view plugin because the widget.view is a true
// safeReference to a pluginManager.pluggableMstType('view', 'stateModel')
class FakeViewPlugin extends Plugin {
  name = 'FakeViewPlugin'

  install(pluginManager: PluginManager) {
    pluginManager.addViewType(() => {
      return new ViewType({
        name: 'FakeView',
        stateModel: FakeViewModel,
        ReactComponent: () => <div>Hello world</div>,
      })
    })
  }
}

test('adds relative URL (BAM)', () => {
  const { widget } = standardInitializer()
  widget.setTrackData({
    uri: 'volvox-sorted.bam',
    locationType: 'UriLocation',
  })
  expect(widget.trackName).toBe('volvox-sorted.bam')
  expect(widget.isFtp).toBe(false)
  expect(widget.isRelativeUrl).toBe(true)
  expect(widget.assembly).toBe('volvox')
  expect(widget.trackType).toBe('AlignmentsTrack')
})

test('adds full URL (BAM)', () => {
  const { widget } = standardInitializer()
  widget.setTrackData({
    uri: 'https://google.com/volvox-sorted.bam',
    locationType: 'UriLocation',
  })
  expect(widget.trackName).toBe('volvox-sorted.bam')
  expect(widget.isRelativeUrl).toBe(false)
  expect(widget.assembly).toBe('volvox')
})

test('tests on an view without view.assemblyNames', () => {
  const pluginManager = new PluginManager([new FakeViewPlugin()])
  pluginManager.createPluggableElements()
  pluginManager.configure()

  const SessionModel = types.model({
    view: FakeViewModel,
    widget: stateModelFactory(pluginManager),
  })
  // no assemblyNames on the view, just in case some view does not implement
  // view.assemblyNames (it is just a convenience)
  const { widget } = SessionModel.create({
    view: {
      type: 'FakeView',
      id: 'testing',
    },
    widget: {
      type: 'AddTrackWidget',
      view: 'testing',
    },
  })
  widget.setTrackData({
    uri: 'volvox-sorted.bam',
    locationType: 'UriLocation',
  })
  expect(widget.trackName).toBe('volvox-sorted.bam')
  expect(widget.isRelativeUrl).toBe(true)
  expect(widget.assembly).toBe(undefined)
})

test('adds bam', () => {
  const { widget } = standardInitializer()
  widget.setTrackData({
    uri: 'volvox-sorted.bam',
    locationType: 'UriLocation',
  })
  expect(widget.trackType).toBe('AlignmentsTrack')
})

test('adds cram', () => {
  const { widget } = standardInitializer()
  widget.setTrackData({
    uri: 'volvox-sorted.cram',
    locationType: 'UriLocation',
  })
  expect(widget.trackType).toBe('AlignmentsTrack')
})

test('adds .vcf.gz', () => {
  const { widget } = standardInitializer()
  widget.setTrackData({
    uri: 'volvox-sorted.vcf.gz',
    locationType: 'UriLocation',
  })
  expect(widget.trackType).toBe('VariantTrack')
})

test('adds .gff3', () => {
  const { widget } = standardInitializer()
  widget.setTrackData({
    uri: 'volvox-sorted.gff3',
    locationType: 'UriLocation',
  })
  expect(widget.trackType).toBe('FeatureTrack')
})

test('a variant file is indexed on add only when ticked', () => {
  const { widget } = standardInitializer()
  widget.setTrackData({
    uri: 'volvox-sorted.vcf.gz',
    locationType: 'UriLocation',
  })
  expect(widget.textIndexTrack).toBe(false)
  widget.setTextIndexTrack(true)
  expect(widget.textIndexTrack).toBe(true)
})

test('adds .hic', () => {
  const { widget } = standardInitializer()
  widget.setTrackData({
    uri: 'volvox-sorted.hic',
    locationType: 'UriLocation',
  })
  expect(widget.trackType).toBe('HicTrack')
})

test('adds bam localpath', () => {
  const { widget } = standardInitializer()
  widget.setTrackData({
    localPath: 'volvox-sorted.bam',
    locationType: 'LocalPathLocation',
  })
  expect(widget.trackType).toBe('AlignmentsTrack')
  expect(widget.trackName).toBe('volvox-sorted.bam')
  // the localPath is not a "relativeUrl"
  expect(widget.isRelativeUrl).toBe(false)
  expect(widget.isFtp).toBe(false)
  expect(widget.wrongProtocol).toBe(false)
  expect(widget.assembly).toBe('volvox')
})

test('clearData resets all volatile state', () => {
  const { widget } = standardInitializer()

  // Set various state
  widget.setTrackData({
    uri: 'test.bam',
    locationType: 'UriLocation',
  })
  widget.setIndexTrackData({
    uri: 'test.bam.bai',
    locationType: 'UriLocation',
  })
  widget.setTrackName('Custom Name')
  widget.setTrackType('FeatureTrack')
  widget.setAssembly('customAssembly')
  widget.setAdapterHint('BamAdapter')
  widget.setTextIndexTrack(false)
  widget.setTextIndexingConf({ attributes: ['Gene'], exclude: ['mRNA'] })
  widget.setMixinData({ extra: 'data' })

  // Verify state was set
  expect(widget.trackData).toBeDefined()
  expect(widget.indexTrackData).toBeDefined()
  expect(widget.altTrackName).toBe('Custom Name')
  expect(widget.altTrackType).toBe('FeatureTrack')
  expect(widget.altAssemblyName).toBe('customAssembly')
  expect(widget.adapterHint).toBe('BamAdapter')
  expect(widget.textIndexTrack).toBe(false)
  expect(widget.textIndexingConf).toEqual({
    attributes: ['Gene'],
    exclude: ['mRNA'],
  })
  expect(widget.mixinData).toEqual({ extra: 'data' })

  // Clear and verify reset
  widget.clearData()

  expect(widget.trackData).toBeUndefined()
  expect(widget.indexTrackData).toBeUndefined()
  expect(widget.altTrackName).toBeUndefined()
  expect(widget.altTrackType).toBe('')
  expect(widget.altAssemblyName).toBe('')
  expect(widget.adapterHint).toBeUndefined()
  expect(widget.textIndexChoice).toBeUndefined()
  expect(widget.textIndexingConf).toBeUndefined()
  expect(widget.mixinData).toEqual({})
})

test('setTrackData clears adapterHint for re-evaluation', () => {
  const { widget } = standardInitializer()

  widget.setTrackData({
    uri: 'test.bam',
    locationType: 'UriLocation',
  })
  widget.setAdapterHint('BamAdapter')
  expect(widget.adapterHint).toBe('BamAdapter')

  // Changing track data should clear the adapter hint
  widget.setTrackData({
    uri: 'test.vcf.gz',
    locationType: 'UriLocation',
  })
  expect(widget.adapterHint).toBeUndefined()
})

class HintClaimingPlugin extends Plugin {
  name = 'HintClaimingPlugin'
  install(pluginManager: PluginManager) {
    addAdapterGuesser(pluginManager, (_file, _index, adapterHint) =>
      adapterHint === undefined ? undefined : { type: 'HintClaimed' },
    )
  }
}

test('an untouched adapter selector passes plugin guessers no hint', () => {
  const { widget } = standardInitializer([new HintClaimingPlugin()])
  widget.setTrackData({ uri: 'test.vcf.gz', locationType: 'UriLocation' })
  expect(widget.trackAdapter?.type).toBe('VcfTabixAdapter')
})

test('setIndexTrackData keeps adapterHint', () => {
  const { widget } = standardInitializer()

  widget.setTrackData({
    uri: 'test.bam',
    locationType: 'UriLocation',
  })
  widget.setAdapterHint('BamAdapter')

  // an index names no format, so supplying one must not discard the choice
  widget.setIndexTrackData({
    uri: 'test.bam.csi',
    locationType: 'UriLocation',
  })
  expect(widget.adapterHint).toBe('BamAdapter')
})

test('detects FTP URLs in track data', () => {
  const { widget } = standardInitializer()

  widget.setTrackData({
    uri: 'ftp://example.com/test.bam',
    locationType: 'UriLocation',
  })
  expect(widget.isFtp).toBe(true)
})

test('detects FTP URLs in index data', () => {
  const { widget } = standardInitializer()

  widget.setTrackData({
    uri: 'https://example.com/test.bam',
    locationType: 'UriLocation',
  })
  widget.setIndexTrackData({
    uri: 'ftp://example.com/test.bam.bai',
    locationType: 'UriLocation',
  })
  expect(widget.isFtp).toBe(true)
})

test('warningMessage returns FTP warning', () => {
  const { widget } = standardInitializer()

  widget.setTrackData({
    uri: 'ftp://example.com/test.bam',
    locationType: 'UriLocation',
  })
  expect(widget.warningMessage).toContain('ftp protocol')
})

test('warningMessage returns relative URL warning', () => {
  const { widget } = standardInitializer()

  widget.setTrackData({
    uri: 'path/to/test.bam',
    locationType: 'UriLocation',
  })
  expect(widget.warningMessage).toContain('relative URL')
})

test('root-relative URLs are not considered relative', () => {
  const { widget } = standardInitializer()

  widget.setTrackData({
    uri: '/absolute/path/test.bam',
    locationType: 'UriLocation',
  })
  expect(widget.isRelativeUrl).toBe(false)
})

test('mixinData is stored and can be retrieved', () => {
  const { widget } = standardInitializer()

  expect(widget.mixinData).toEqual({})

  widget.setMixinData({
    adapter: {
      customOption: 'value',
    },
    metadata: {
      description: 'Test track',
    },
  })

  expect(widget.mixinData).toEqual({
    adapter: {
      customOption: 'value',
    },
    metadata: {
      description: 'Test track',
    },
  })
})

test('trackName falls back to filename when altTrackName is empty', () => {
  const { widget } = standardInitializer()

  widget.setTrackData({
    uri: 'https://example.com/my-track.bam',
    locationType: 'UriLocation',
  })
  expect(widget.trackName).toBe('my-track.bam')

  widget.setTrackName('Custom Name')
  expect(widget.trackName).toBe('Custom Name')
})

test('an emptied track name stays empty rather than refilling the filename', () => {
  const { widget } = standardInitializer()

  widget.setTrackData({
    uri: 'https://example.com/my-track.bam',
    locationType: 'UriLocation',
  })
  widget.setTrackName('')
  expect(widget.trackName).toBe('')
  expect(widget.submittableTrackName).toBe('')
})

test('a whitespace-only track name is not submittable', () => {
  const { widget } = standardInitializer()

  widget.setTrackData({
    uri: 'https://example.com/my-track.bam',
    locationType: 'UriLocation',
  })
  widget.setTrackName('   ')
  expect(widget.submittableTrackName).toBe('')
})

test('assembly falls back to view assemblyNames when altAssemblyName is empty', () => {
  const { widget } = standardInitializer()

  // Should use view's assembly
  expect(widget.assembly).toBe('volvox')

  // Setting altAssemblyName should override
  widget.setAssembly('customAssembly')
  expect(widget.assembly).toBe('customAssembly')
})

test('handles undefined view gracefully', () => {
  const pluginManager = new PluginManager([new FakeViewPlugin()])
  pluginManager.createPluggableElements()
  pluginManager.configure()

  const SessionModel = types.model({
    widget: stateModelFactory(pluginManager),
  })

  const { widget } = SessionModel.create({
    widget: {
      type: 'AddTrackWidget',
      // no view reference
    },
  })

  // Should not throw when view is undefined
  expect(widget.assembly).toBeUndefined()
})

test('BAM file with .out in filename should infer BamAdapter not MashMapAdapter', () => {
  const { widget } = standardInitializer()

  widget.setTrackData({
    uri: 'brain.16493_7_8.sortedByCoord.out.bam',
    locationType: 'UriLocation',
  })
  widget.setIndexTrackData({
    uri: 'brain.16493_7_8.sortedByCoord.out.bam.bai',
    locationType: 'UriLocation',
  })
  expect(widget.trackAdapterType).toBe('BamAdapter')
  expect(widget.trackType).toBe('AlignmentsTrack')
})

test('adapterHintNotConfigurable distinguishes resolvable hints from dead ones', () => {
  const { widget } = standardInitializer()
  widget.setTrackData({ uri: 'test.txt', locationType: 'UriLocation' })

  // BamAdapter has a guesser branch keyed to the hint, so it resolves even on a
  // .txt filename
  widget.setAdapterHint('BamAdapter')
  expect(widget.trackAdapterType).toBe('BamAdapter')
  expect(widget.adapterHintNotConfigurable).toBe(false)

  // an adapter with no guesser branch falls through to UNKNOWN; ConfirmTrack
  // keeps the adapter dropdown on screen for it
  widget.setAdapterHint('NonexistentAdapter')
  expect(widget.trackAdapterType).toBe('UNKNOWN')
  expect(widget.adapterHintNotConfigurable).toBe(true)
})

function makeHg38Session() {
  // Includes Alignments so BAM is guessable; assembly mocks make getTrackConfig non-undefined
  const pluginManager = new PluginManager([
    new FakeViewPlugin(),
    new Alignments(),
  ])
  pluginManager.createPluggableElements()
  pluginManager.configure()

  const SessionModel = types
    .model({
      view: FakeViewModel,
      widget: stateModelFactory(pluginManager),
    })
    .volatile(() => ({
      rpcManager: {},
      configuration: {},
      assemblies: [{ name: 'hg38' }],
      assemblyManager: { get: (_name: string) => ({ name: 'hg38' }) },
    }))

  return SessionModel.create(
    {
      view: { id: 'v', type: 'FakeView', assemblyNames: ['hg38'] },
      widget: { type: 'AddTrackWidget', view: 'v' },
    },
    { pluginManager },
  )
}

test('getTrackConfig does not add assembly-pair fields for non-synteny adapters', () => {
  const { widget } = makeHg38Session()
  widget.setTrackData({
    uri: 'https://example.com/test.bam',
    locationType: 'UriLocation',
  })

  const config = widget.getTrackConfig(Date.now())
  expect(config?.adapter).not.toHaveProperty('queryAssembly')
  expect(config?.adapter).not.toHaveProperty('targetAssembly')
})

test('getTrackConfig includes assembly-pair fields supplied via mixinData', () => {
  const { widget } = makeHg38Session()
  widget.setTrackData({
    uri: 'https://example.com/test.bam',
    locationType: 'UriLocation',
  })
  widget.setMixinData({
    adapter: { queryAssembly: 'mm10', targetAssembly: 'hg38' },
  })

  const config = widget.getTrackConfig(Date.now())
  expect(config?.adapter).toMatchObject({
    queryAssembly: 'mm10',
    targetAssembly: 'hg38',
  })
})

// a synteny track is only offered by a view whose every assembly it lists
// (filterTracks/containsAll), so a contributed assemblyNames must REPLACE the
// widget's single-assembly default, not concatenate onto it
test('getTrackConfig lets mixinData replace the track assemblyNames', () => {
  const { widget } = makeHg38Session()
  widget.setTrackData({
    uri: 'https://example.com/test.bam',
    locationType: 'UriLocation',
  })
  widget.setMixinData({ assemblyNames: ['mm10', 'hg38'] })

  expect(widget.getTrackConfig(Date.now())?.assemblyNames).toEqual([
    'mm10',
    'hg38',
  ])
})

test('getTrackConfig keeps the view assembly when mixinData contributes none', () => {
  const { widget } = makeHg38Session()
  widget.setTrackData({
    uri: 'https://example.com/test.bam',
    locationType: 'UriLocation',
  })

  expect(widget.getTrackConfig(Date.now())?.assemblyNames).toEqual(['hg38'])
})

// The fields `addTrackFromWidget` reads off the result. The `deepmerge`
// dependency used to erase them — a config the widget fully specifies came back
// as a bare index signature, so every one of these had to be re-narrowed by
// hand at the call site and none could be passed to a parameter with a real
// type. `deepMerge` returns the base's type, and this holds it there.
test('getTrackConfig fills the identity fields the add path reads', () => {
  const { widget } = makeHg38Session()
  widget.setTrackData({
    uri: 'https://example.com/test.bam',
    locationType: 'UriLocation',
  })

  const config = widget.getTrackConfig(1_700_000_000_000)
  expect(config?.type).toBe('AlignmentsTrack')
  expect(config?.name).toBe('test.bam')
  expect(config?.assemblyNames).toEqual(['hg38'])
  expect(typeof config?.trackId).toBe('string')
  expect(config?.trackId).toContain('test.bam')
})

test('a picker cannot replace the identity fields', () => {
  const { widget } = makeHg38Session()
  widget.setTrackData({
    uri: 'https://example.com/test.bam',
    locationType: 'UriLocation',
  })
  widget.setMixinData({ trackId: 7, type: 'FeatureTrack', name: ['x'] })

  const config = widget.getTrackConfig(1_700_000_000_000)
  expect(config?.trackId).toContain('test.bam')
  expect(config?.type).toBe('AlignmentsTrack')
  expect(config?.name).toBe('test.bam')
})

test('a new file drops the track type picked for the last one', () => {
  const { widget } = standardInitializer()
  widget.setTrackData({ uri: 'a.vcf.gz', locationType: 'UriLocation' })
  widget.setTrackType('FeatureTrack')
  widget.setTrackData({ uri: 'a.bam', locationType: 'UriLocation' })
  expect(widget.trackType).toBe('AlignmentsTrack')
})
