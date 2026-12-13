---
id: addtrackmodel
title: AddTrackModel
description: "Holds the Add track widget's form: the data file and its index, the adapter and track type guessed from them, the track name and assembly, and the URL list for adding several tracks at once."
sidebar_label: Widget -> AddTrackModel
---

Auto-generated from the @jbrowse/mobx-state-tree model in the source. See the [developer guide](/docs/developer_guide/) for concepts. Provided by the `data-management` plugin. [View source](https://github.com/GMOD/jbrowse-components/blob/main/plugins/data-management/src/AddTrackWidget/model.ts).

Holds the Add track widget's form: the data file and its index, the adapter
and track type guessed from them, the track name and assembly, and the URL
list for adding several tracks at once.

## Properties

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="property-id">**id**</span><br><code>string</code> · default <code>createElementId()</code> | The identifier references to this node resolve through. A snapshot that leaves it out gets a generated one. |
| <span id="property-type">**type**</span><br><code>"AddTrackWidget"</code> | Always `"AddTrackWidget"`, the name a snapshot selects this model by. |
| <span id="property-view">**view**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>BaseViewModel &amp; Pick&lt;…&gt; &#124; undefined</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code><a href="../baseviewmodel">BaseViewModel</a> &amp; Pick&lt;AbstractViewModel, "assemblyNames" &#124; "regionHost" &#124; "trackContainerFor" &#124; "trackContainers" &#124; "type"&gt; &#124; undefined</code></pre></dialog></span> |  |
| <span id="property-trackcontainerid">**trackContainerId**</span><br><code>string &#124; undefined</code> | Which of the view's track containers the new track opens in, by id. Absent, the usual case, means the view itself. The same property on HierarchicalTrackSelectorWidget sets this one. |

## Volatiles

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="volatile-samplestsvlocation">**samplesTsvLocation**</span><br><code>FileLocation &#124; undefined</code> | The samples table picked in the form; the track config carries it only while the adapter takes one (`chosenSamplesTsvLocation`). |
| <span id="volatile-textindexchoice">**textIndexChoice**</span><br><code>boolean &#124; undefined</code> | the form's answer to "Index track for text searching?"; undefined until the user ticks or clears it, when `textIndexTrack` answers by file type |
| <span id="volatile-workflowname">**workflowName**</span><br><code>string</code> | The workflow on screen. Outside `createVolatileState`, so it outlives `clearData`: a user adding several MAF tracks keeps the MAF form. |
| <span id="volatile-trackdata">**trackData**</span><br><code>FileLocation &#124; undefined</code> |  |
| <span id="volatile-indextrackdata">**indexTrackData**</span><br><code>FileLocation &#124; undefined</code> |  |
| <span id="volatile-altassemblyname">**altAssemblyName**</span><br><code>string</code> |  |
| <span id="volatile-alttrackname">**altTrackName**</span><br><code>string &#124; undefined</code> |  |
| <span id="volatile-alttracktype">**altTrackType**</span><br><code>string</code> |  |
| <span id="volatile-adapterhint">**adapterHint**</span><br><code>string &#124; undefined</code> |  |
| <span id="volatile-textindexingconf">**textIndexingConf**</span><br><code>IndexingAttr &#124; undefined</code> |  |
| <span id="volatile-mixindata">**mixinData**</span><br><code>Record&lt;string, unknown&gt;</code> |  |
| <span id="volatile-mixinmissing">**mixinMissing**</span><br><code>string &#124; undefined</code> |  |
| <span id="volatile-detectedindexname">**detectedIndexName**</span><br><code>string &#124; undefined</code> |  |
| <span id="volatile-workflowforms">**workflowForms**</span><br><code>Record&lt;string, object &#124; undefined&gt;</code> |  |

## Getters

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="getter-trackcontainer">**trackContainer**</span><br><code>TrackContainer &#124; undefined</code> | The track list a submitted track opens in. |
| <span id="getter-trackadapter">**trackAdapter**</span><br><code>AdapterConfig &#124; undefined</code> |  |
| <span id="getter-trackname">**trackName**</span><br><code>string</code> |  |
| <span id="getter-submittabletrackname">**submittableTrackName**</span><br><code>string</code> | The trimmed name the track is added under. Check this one for an all-whitespace entry: `!!trackName` accepts `' '` and creates a track whose name is blank in the selector. |
| <span id="getter-uris">**uris**</span><br><code>(string &#124; undefined)[]</code> |  |
| <span id="getter-isftp">**isFtp**</span><br><code>boolean</code> |  |
| <span id="getter-isrelativeurl">**isRelativeUrl**</span><br><code>boolean</code> |  |
| <span id="getter-wrongprotocol">**wrongProtocol**</span><br><code>boolean</code> |  |
| <span id="getter-adapterhintnotconfigurable">**adapterHintNotConfigurable**</span><br><code>boolean</code> | Returns true if the user selected an adapter from the dropdown but the extension point couldn't build a config for it |
| <span id="getter-assembly">**assembly**</span><br><code>string &#124; undefined</code> |  |
| <span id="getter-trackadaptertype">**trackAdapterType**</span><br><code>string &#124; undefined</code> |  |
| <span id="getter-textindextrack">**textIndexTrack**</span><br><code>boolean</code> | Whether the track is indexed for text search when added: the user's choice, else on for an annotation file and off for a variant file |
| <span id="getter-takessamplestable">**takesSamplesTable**</span><br><code>boolean</code> | Whether the selected adapter reads a samples table, its `samplesTsvLocation` slot, which the form then offers. Not a BED's, keyed on the display's `rows.field`, which this form cannot set. |
| <span id="getter-chosensamplestsvlocation">**chosenSamplesTsvLocation**</span><br><code>FileLocation &#124; undefined</code> | The samples table the track config carries: the one picked, while the adapter takes one. |
| <span id="getter-localindexneed">**localIndexNeed**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>{…} &#124; { kind: "required"; adapterType: string; … } &#124; undefined</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>{ kind: "wholeFile"; adapterType: string; suffix?: undefined; } &#124; { kind: "required"; adapterType: string; suffix: string; } &#124; undefined</code></pre></dialog></span> | What a file picked from this computer is missing: its index (`required`, and the track cannot be added), or nothing, because it is read whole (`wholeFile`), as a local `.fa.gz` is even given its `.fai`. Only when the format table's adapter is the one guessed, so a plugin's own guess is left be. |
| <span id="getter-tracktype">**trackType**</span><br><code>string</code> |  |
| <span id="getter-warningmessage">**warningMessage**</span><br><span class="cell-more"><button type="button" class="cell-more-trigger"><code>"" &#124; …</code></button><dialog class="cell-dialog"><form method="dialog"><button class="cell-dialog-close" aria-label="Close">✕</button></form><pre><code>"" &#124; "Warning: JBrowse cannot access files using the ftp protocol" &#124; "Warning: You entered a http:// resources but we cannot access HTTP\n resources from JBrowse when it is running on https. Please use an\n https URL for your track, or access the JBrowse app from the http\n protocol" &#124; "Warning: one or more of your files do not provide the protocol e.g.\n https://, please provide an absolute URL unless you are sure a\n relative URL is intended."</code></pre></dialog></span> |  |

## Methods

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="method-gettrackconfig">**getTrackConfig**</span><br><code>(timestamp: number) =&gt; DraftTrackConfig &#124; undefined</code> |  |

## Actions

<!-- prettier-ignore -->
| Member | Description |
| --- | --- |
| <span id="action-setmixindata">**setMixinData**</span><br><code>(arg: Record&lt;string, unknown&gt;, missing?: string) =&gt; void</code> | What the adapter's picker adds to the track config, and why it cannot make a track yet, if it cannot. |
| <span id="action-setworkflowform">**setWorkflowForm**</span><br><code>(key: string, form: object) =&gt; void</code> | Store one workflow's form; `workflowForm` in core reads and patches it. |
| <span id="action-setworkflowname">**setWorkflowName**</span><br><code>(name: string) =&gt; void</code> |  |
| <span id="action-setadapterhint">**setAdapterHint**</span><br><code>(obj: string) =&gt; void</code> |  |
| <span id="action-setsamplestsvlocation">**setSamplesTsvLocation**</span><br><code>(loc: FileLocation) =&gt; void</code> | Picks the samples table the form offers beside the main file. |
| <span id="action-settextindexingconf">**setTextIndexingConf**</span><br><code>(conf: IndexingAttr) =&gt; void</code> |  |
| <span id="action-settextindextrack">**setTextIndexTrack**</span><br><code>(flag: boolean) =&gt; void</code> |  |
| <span id="action-settrackdata">**setTrackData**</span><br><code>(obj: FileLocation) =&gt; void</code> |  |
| <span id="action-setindextrackdata">**setIndexTrackData**</span><br><code>(obj: FileLocation) =&gt; void</code> |  |
| <span id="action-setdetectedindex">**setDetectedIndex**</span><br><code>(obj: FileLocation, name: string) =&gt; void</code> | Records an index found beside the main file. Ignored when an index is already set, since a probe resolving late must never overwrite one typed while it was in flight. |
| <span id="action-setassembly">**setAssembly**</span><br><code>(str: string) =&gt; void</code> |  |
| <span id="action-settrackname">**setTrackName**</span><br><code>(str: string) =&gt; void</code> |  |
| <span id="action-settracktype">**setTrackType**</span><br><code>(str: string) =&gt; void</code> |  |
| <span id="action-cleardata">**clearData**</span><br><code>() =&gt; void</code> |  |
| <span id="action-stagelocations">**stageLocations**</span><br><code>(locations: FileLocation[]) =&gt; void</code> | Opens the bulk workflow with these local files added to any already staged. |
