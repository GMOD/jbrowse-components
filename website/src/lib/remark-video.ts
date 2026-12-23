import { visit } from 'unist-util-visit'

import { liveHref } from './code-base.ts'
import { videoSpecName } from './figure-live-links.ts'
import { escapeAttr, escapeHtml, parseAttrs } from './inline-html.ts'
import {
  videoCaptioned,
  videoFrames,
  videoLiveRefs,
  videoPastes,
  videoSteps,
  videoTours,
} from './liveLinks.generated.ts'
import {
  recipeButtonHtml,
  tourHref,
  videoRecipeDialogHtml,
} from './spec-recipe/html.ts'
import {
  buildRecipe,
  openRecipe,
  opensJBrowse,
} from './spec-recipe/recipe.ts'

import type { Heading, Root } from 'mdast'
import type { Plugin } from 'unified'

// Rewrites a literal `<Video .../>` string in markdown into an HTML5 <video>
// inside a <figure>, at build time. The motion counterpart of remark-figure.ts,
// and deliberately its shape: a caption under the frame, and a link to the live
// session the tour was filmed in.
//
//   <Video src="/media/pangenome/pggb_subgraph_launch.mp4" caption="Cutting a subgraph out of the locus on screen." />
//
// One line, however long the caption runs, with a blank line under it. A tag
// that wraps is not an html block — its first line is not a whole tag, so
// markdown reads the thing as a paragraph and the figure comes out beside the
// empty <p> that leaves. check-video-specs refuses both shapes.
//
// Attributes:
//   src      required; the mp4 url (local `/media/...` or absolute https://…)
//   poster   optional; defaults to the `.jpg` generate-video.ts writes beside it
//   caption  optional; figcaption text
//   loop     "true" to loop
//   autoplay "true" implies muted and drops the controls, for a silent looping
//            preview. Use it for a clip that is a few seconds of one motion; a
//            tour with steps in it needs the controls, since a reader who missed
//            a step has no other way back to it.
//
// The poster and the caption track are both derived from `src` rather than left
// to each call site to remember: the poster is what makes an unplayed embed a
// picture rather than a black rectangle, and the track is what makes the step
// labels readable to anything but an eye.
//
// `<Tour name="soybean/sort_by_copy_number" caption="..." />` is the same route
// with no clip (scripts/tour-specs.ts): the caption, the Try it live link and
// the steps dialog, as a line of its own on the page.
const embedRe = /<(Video|Tour)\s+([\s\S]*?)\s*\/>/g

// Where each clip sits on the page, for the jump bar DocsLayout puts under the
// h1. A reader who came for the walkthrough is otherwise scrolling a tutorial
// that runs to a thousand lines looking for a black rectangle.
export interface VideoRef {
  id: string
  // the h2/h3 the clip sits under, which is what the bar labels the link with;
  // empty for a clip above the first of them
  section: string
  // opens the clip's starting session with its steps pointed out in the app
  tourUrl?: string
  // false for a `<Tour>`, which plays nothing on the page
  clip: boolean
}

// h2 and h3, which is what rehype-collect-toc puts in the table of contents.
// Deeper than that and the bar labels a clip with a heading the reader cannot
// find in the TOC beside it — and an h4 on these pages is a sentence
// ("One node per bubble, when the window is wider than the graph can draw"),
// which is a link nobody reads to the end of.
const SECTION_DEPTHS = new Set([2, 3])

// The section headings, so a link can say where it lands rather than repeating
// the caption, which is a sentence. `{#custom-id}` is already off the text by
// the time this runs — remarkCustomHeadingId is earlier in the pipeline.
function headingText(node: Heading) {
  const parts: string[] = []
  visit(node, child => {
    if (child.type === 'text' || child.type === 'inlineCode') {
      parts.push(child.value)
    }
  })
  return parts.join('').trim()
}

const remarkVideo: Plugin<[], Root> = () => {
  return (tree, file) => {
    const videos: VideoRef[] = []
    const anchors: string[] = []
    let dialogCount = 0
    // The heading the walk is under. `visit` with no test runs in document
    // order, so the last one seen when a tag turns up is the one above it.
    let section = ''
    // Named for the spec rather than numbered, so a clip added above one keeps
    // every link to it working. A page embedding the same clip twice would
    // otherwise mint the id twice and check-duplicate-ids would fail the build.
    const anchorFor = (name: string) => {
      const stem = name ? `video-${name.replaceAll('/', '-')}` : 'video-embed'
      let id = stem
      let n = 2
      while (anchors.includes(id)) {
        id = `${stem}-${n}`
        n++
      }
      anchors.push(id)
      return id
    }
    // What a route's embed offers beside its caption: the live link, and the
    // dialog of its steps and settings with the button that opens it.
    const offersFor = (name: string, clip: boolean) => {
      const ref = videoLiveRefs[name]
      const live = ref === undefined ? undefined : liveHref(ref)
      // The dialog's first line opens the session the video STARTS in, which
      // is not the state it ends in. A feed cannot open a dialog and a clip
      // with no steps has none, so those keep that link in the caption.
      const recipe =
        live && file.data.feed !== true ? buildRecipe(live, name) : undefined
      const opens =
        recipe ??
        (live && file.data.feed !== true && opensJBrowse(live)
          ? openRecipe(live, name)
          : undefined)
      const steps = videoSteps[name] ?? []
      const tour = videoTours[name]
      const tourUrl =
        opens && steps.length && tour
          ? tourHref(opens.liveUrl, tour)
          : undefined
      const id = `video-dialog-${dialogCount}`
      const help =
        opens && steps.length
          ? {
              button: recipeButtonHtml(
                id,
                tourUrl ? 'Steps and settings' : 'Open and follow along',
                tourUrl
                  ? `The steps this ${clip ? 'video' : 'tour'} takes, and how to rebuild its session`
                  : 'Open the session this video starts in and take its steps yourself',
              ),
              dialog: videoRecipeDialogHtml(
                opens,
                id,
                { steps, paste: videoPastes[name], tour, clip },
                recipe,
              ),
            }
          : { button: '', dialog: '' }
      if (help.dialog) {
        dialogCount++
      }
      return { live, tourUrl, ...help }
    }
    const tryLive = (tourUrl: string) =>
      ` <a class="spec-help spec-live" href="${escapeAttr(tourUrl)}" target="_blank" rel="noopener noreferrer">Try it live, point-and-click ↗</a>`
    const tourFor = (attrList: string) => {
      const { name = '', caption = '' } = parseAttrs(attrList)
      const { tourUrl, button, dialog } = offersFor(name, false)
      const anchor = anchorFor(name)
      videos.push({ id: anchor, section, tourUrl, clip: false })
      return `<div class="tour-embed" id="${anchor}"><p>${escapeHtml(caption)}${tourUrl ? tryLive(tourUrl) : ''} ${button}</p>${dialog}</div>`
    }
    const figureFor = (attrList: string) => {
      const attrs = parseAttrs(attrList)
      const rawSrc = attrs.src ?? ''
      const mp4 = rawSrc
      // eslint-disable-next-line no-restricted-syntax -- a site video, not a data file
      const poster = attrs.poster ?? rawSrc.replace(/\.mp4$/, '.jpg')
      const caption = escapeHtml(attrs.caption ?? '')
      const autoplay = attrs.autoplay === 'true'
      // autoplay only works muted, and a clip that starts by itself has no use
      // for a play button
      const flags =
        (autoplay ? ' autoplay muted playsinline' : ' controls playsinline') +
        (attrs.loop === 'true' || autoplay ? ' loop' : '')
      // One source, because the generator writes one: h264 in mp4 plays in every
      // browser that plays anything, and the VP9 alternative measured larger for
      // this content rather than smaller.
      const sources = `<source src="${mp4}" type="video/mp4"/>`
      const name = videoSpecName(rawSrc) ?? ''
      // The step labels the tour draws into its own frames, as text. Burned-in
      // words are invisible to a screen reader and to search, so the same strings
      // ship again as a track — generate-video.ts writes the `.vtt` beside the
      // mp4 and the store carries it. Emitted only for the tours that have one,
      // since a <track> whose src 404s leaves the control on with nothing behind
      // it.
      //
      // NOT `default`. The clip already draws each line across its own lower
      // centre, which is where a player puts its cues too, so a track that came
      // on by itself would put the same words on screen twice, on top of each
      // other. What the element is for is that the text
      // EXISTS — selectable, readable by a screen reader, and offered by the
      // player's own captions control to anyone who wants it larger.
      const captions = videoCaptioned.includes(name)
        // eslint-disable-next-line no-restricted-syntax -- a site video, not a data file
        ? `<track kind="captions" srclang="en" label="Steps" src="${rawSrc.replace(/\.mp4$/, '.vtt')}"/>`
        : ''
      // The tour's own frame, so the box is the right shape from the first paint.
      // Without it a <video> is 300x150 until its metadata arrives and then jumps
      // to the column width, which on these clips is most of a screen of reflow —
      // they run from 600 to 1790 px tall.
      const frame = videoFrames[name]
      const size = frame
        ? ` width="${frame.width}" height="${frame.height}"`
        : ''
      const video =
        `<video${flags}${size} preload="metadata" poster="${poster}" ` +
        `aria-label="${escapeAttr(attrs.caption ?? '')}" ` +
        `style="max-width:100%${autoplay ? ';height:auto' : ''}">${sources}${captions}</video>`
      // The frame's own shape, as numbers rather than an aspect-ratio: the box
      // the CSS builds is the clip PLUS a strip for the player's control bar,
      // and a ratio cannot carry that constant. video-overlay.css.
      const frameVars = frame
        ? ` style="--video-w:${frame.width};--video-h:${frame.height}"`
        : ''
      // autoplay's clip has no controls and starts on its own, so there is
      // nothing for a play button to do. A controlled clip stays greyed out
      // behind one until clicked, same as the poster it replaces.
      const frameVideo = autoplay
        ? video
        : `<div class="video-frame"${frameVars}>${video}` +
          `<button type="button" class="video-play-overlay" aria-label="Play video">` +
          `<span class="video-play-icon" aria-hidden="true"></span></button></div>`
      const { live, tourUrl, button, dialog } = offersFor(name, true)
      const link = tourUrl
        ? tryLive(tourUrl)
        : live && !dialog
          ? ` <a href="${live}" target="_blank" rel="noopener noreferrer">Open the session this video starts in ↗</a>`
          : ''
      const anchor = anchorFor(name)
      videos.push({ id: anchor, section, tourUrl, clip: true })
      return `<figure id="${anchor}">${frameVideo}<figcaption>${caption}${link} ${button}</figcaption>${dialog}</figure>`
    }
    visit(tree, node => {
      if (node.type === 'heading' && SECTION_DEPTHS.has(node.depth)) {
        section = headingText(node)
      } else if (node.type === 'html' && /<(?:Video|Tour)\s/.test(node.value)) {
        // Each tag is replaced in place rather than becoming the whole node: a
        // node is a markdown BLOCK, so a tag with a second tag or a line of
        // prose under it used to take its neighbour with it, silently.
        // check-video-specs.ts asks for the blank line anyway.
        node.value = node.value.replaceAll(
          embedRe,
          (_match, tag: string, attrList: string) =>
            tag === 'Tour' ? tourFor(attrList) : figureFor(attrList),
        )
      }
    })
    file.data.videos = videos
  }
}

export default remarkVideo
