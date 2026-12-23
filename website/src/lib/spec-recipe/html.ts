import { desktopLinkHtml } from '../desktop-link.ts'
import { escapeAttr } from '../inline-html.ts'
import { APP_TAB, CLI_TAB, JSON_TAB_KIND } from '../tab-kinds.ts'

import { OWN_FILE } from './configTracks.ts'
import { EMBED_PACKAGE } from './embed.ts'

import type { AgentRecipe } from './agent.ts'
import type { Recipe, RecipeStep, openRecipe } from './recipe.ts'

// Docs markdown is rendered to an HTML string (src/lib/markdown.ts), not to
// Astro components, so this emits a plain <dialog> a small script in
// DocsLayout opens. Tabs are radio inputs switched with CSS — no hydration.

// `**bold**` marks the literal UI label to click, `` `code` `` a value to type.
function renderInline(text: string): string {
  return escapeAttr(text)
    .replaceAll(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replaceAll(/`([^`]+)`/g, '<code>$1</code>')
}

// A code block with a Copy button. The button copies the block's own
// `<code>` text — decoded straight from the figure's link, so what a reader
// copies is exactly what produced the image above and cannot drift from it.
// The copy handler is delegated in DocsLayout (the dialog is not hydrated).
function copyableBlock(
  text: string,
  className: string,
  wrap = '',
  lang = '',
): string {
  return [
    `<div class="code-copywrap${wrap ? ` ${wrap}` : ''}">`,
    '<button type="button" class="code-copy">Copy</button>',
    `<pre class="${className}"><code${lang ? ` class="language-${lang}"` : ''}>${escapeAttr(text)}</code></pre>`,
    '</div>',
  ].join('')
}

// The dialog's connective prose between the steps and code blocks; a helper
// keeps the panels readable and the wording easy to edit in one place.
function note(html: string): string {
  return `<p class="spec-note">${html}</p>`
}

function renderStep(step: RecipeStep): string {
  return [
    '<li>',
    `<span class="spec-step-title">${renderInline(step.title)}</span>`,
    step.note
      ? `<span class="spec-step-note">${renderInline(step.note)}</span>`
      : '',
    step.example
      ? `<span class="spec-step-example">${renderInline(step.example)}</span>`
      : '',
    step.substeps
      ? `<ol class="spec-substeps">${step.substeps.map(renderStep).join('')}</ol>`
      : '',
    '</li>',
  ].join('')
}

function ownDataSteps(steps: RecipeStep[], unmapped: string[]): string {
  return steps.length
    ? [
        note('<strong>From scratch</strong>:'),
        `<ol class="spec-steps">${steps.map(renderStep).join('')}</ol>`,
        unmapped.length
          ? note(
              'Some settings have no step yet: see <strong>Session</strong>.',
            )
          : '',
      ].join('')
    : note(
        'No steps for this view yet: the <strong>Session</strong> tab holds every setting.',
      )
}

type Opens = ReturnType<typeof openRecipe>

const QUICKEST = note(
  '<strong>Quickest</strong>: open the view, then <strong>File → Open track...</strong> for your files.',
)

function desktopLink(
  recipe: Opens,
  id: string,
  label: string,
  className?: string,
) {
  return desktopLinkHtml({
    webUrl: recipe.desktopWebUrl,
    desktopUrl: recipe.desktopUrl,
    label,
    className,
    id: `${id}-desktop`,
  })
}

interface Panel {
  label: string
  // what the tab is, for a page script that carries a reader's pick across
  // every tab widget on the page
  kind: string
  body: string
}

// add-track only WARNS about an assembly its target config has no entry for, so
// the track lands and the instance opens it against nothing. Naming the
// assemblies here is the difference between that and a config that works.
function assembliesNote(assemblies: string[]): string {
  return assemblies.length
    ? ` Needs ${assemblies.map(name => `<code>${escapeAttr(name)}</code>`).join(', ')} in the config (<a href="/docs/cli/#jbrowse-add-assembly"><code>jbrowse add-assembly</code></a>).`
    : ''
}

function cliLead(missing: string[]) {
  const names = missing.map(name => `“${escapeAttr(name)}”`).join(', ')
  return missing.length
    ? `Adds the figure's tracks it can rebuild to your <code>config.json</code>; ${names} ${missing.length === 1 ? 'is' : 'are'} not among them.`
    : 'Adds these tracks to your <code>config.json</code>, <a href="/docs/config_guides/tracks/#configuring-displays">styled</a> as in the figure.'
}

// One panel per way of reproducing the figure. Built as a list so a panel that
// doesn't apply (a notebook snippet for a synteny view) simply isn't in it —
// tab and panel positions stay in step with each other automatically, which
// index-per-panel markup could not guarantee.
export function panels(recipe: Recipe, id: string, inlineOpens = false): Panel[] {
  return [
    {
      ...APP_TAB,
      body: [
        inlineOpens
          ? `<div class="spec-open"><a href="${escapeAttr(recipe.liveUrl)}" target="_blank" rel="noopener">Open this view in JBrowse Web ↗</a> · ${desktopLink(recipe, id, 'Open this view in JBrowse Desktop ↗')}</div>`
          : '',
        recipe.openTrackAddsHere ? QUICKEST : '',
        ownDataSteps(recipe.steps, recipe.unmapped),
      ].join(''),
    },
    agentPanel(recipe.agent),
    ...(recipe.cli
      ? [
          {
            ...CLI_TAB,
            body: [
              note(
                `${cliLead(recipe.cli.missing)} Point each <code>uri</code> at your file${recipe.cli.commands.includes(OWN_FILE) ? ` (replace <code>${OWN_FILE}</code>)` : ''}.`,
              ),
              copyableBlock(recipe.cli.commands, 'spec-json', '', 'bash'),
              note(
                `Run beside <code>config.json</code>, or add <code>--out &lt;dir&gt;</code>.${assembliesNote(recipe.cli.assemblies)}`,
              ),
            ].join(''),
          },
        ]
      : []),
    ...(recipe.python
      ? [
          {
            label: 'Notebook',
            kind: 'notebook',
            body: [
              note(
                'This view in a notebook, with <a href="/docs/jbrowse_anywidget/">jbrowse-anywidget</a>. Swap a track\'s <code>uri</code> for your file.',
              ),
              copyableBlock(recipe.python, 'spec-python', '', 'python'),
            ].join(''),
          },
        ]
      : []),
    ...(recipe.embed
      ? [
          {
            label: 'Embed',
            kind: 'embed',
            body: [
              note(
                `This view in your React 19 app, with <a href="/docs/embedded_components/">${EMBED_PACKAGE}</a> and <code>@jbrowse/core</code>. Add your own files to <code>tracks</code>.`,
              ),
              copyableBlock(recipe.embed, 'spec-json', '', 'tsx'),
            ].join(''),
          },
        ]
      : []),
    ...(recipe.img
      ? [
          {
            label: 'Image',
            kind: 'img',
            body: [
              note(
                '<a href="/docs/jbrowse-img/">jbrowse-img</a> draws this view as an SVG, no browser needed. Swap <code>--config</code> or <a href="/docs/jbrowse-img/#track-params">a track</a> for your own.',
              ),
              copyableBlock(recipe.img.command, 'spec-json', '', 'bash'),
              note(
                'For a PNG, <code>--out figure.png</code> (needs <code>rsvg-convert</code>: <code>apt install librsvg2-bin</code>, <code>brew install librsvg</code>).',
              ),
            ].join(''),
          },
        ]
      : []),
    {
      label: 'Session',
      kind: JSON_TAB_KIND,
      body: [
        note(
          `The <a href="/docs/urlparams/#session-spec">session spec</a> behind the figure, over <a href="${escapeAttr(recipe.configUrl)}">this config</a>.`,
        ),
        copyableBlock(recipe.specJson, 'spec-json', '', 'json'),
      ].join(''),
    },
  ]
}

// The prompt first, then the headless redraw folded under it: one block per
// frame, each with what its command leaves out, and the line stacking them.
function agentPanel({ brief, frames, stack, notes }: AgentRecipe): Panel {
  const commands = [
    ...(frames.length > 1
      ? [
          note(
            `The figure stacks ${frames.length} frames: one command draws each, and ImageMagick stacks them.`,
          ),
        ]
      : []),
    ...frames.flatMap(frame => [
      ...(frame.label
        ? [note(`<strong>${escapeAttr(frame.label)}</strong>`)]
        : []),
      copyableBlock(frame.command, 'spec-json', '', 'bash'),
      ...frame.notes.map(text => note(renderInline(text))),
    ]),
    ...(stack ? [copyableBlock(stack, 'spec-json', '', 'bash')] : []),
    ...notes.map(text => note(renderInline(text))),
  ].join('')
  return {
    label: 'Agent',
    kind: 'agent',
    body: [
      brief
        ? [
            note(
              'Paste into a coding agent, with your goal on the first line.',
            ),
            copyableBlock(brief, 'spec-json', 'spec-prompt'),
            `<details class="spec-more"><summary>Redraw the figure headlessly</summary>${commands}</details>`,
          ].join('')
        : [
            note(
              "Rebuilds the figure headlessly. Edit the session file (location, track settings, your own track under <code>sessionTracks</code>) and rerun.",
            ),
            commands,
          ].join(''),
      note(
        'More: <a href="/docs/agents/">Using JBrowse with AI agents</a>.',
      ),
    ].join(''),
  }
}

function tabsHtml(id: string, list: Panel[]): string {
  const name = `${id}-tabs`
  return [
    '<div class="spec-tabs">',
    ...list.map((panel, i) =>
      [
        `<input type="radio" name="${name}" id="${id}-t${i}" class="spec-tab-input" data-tab-kind="${panel.kind}"${i === 0 ? ' checked' : ''}/>`,
        `<label for="${id}-t${i}" class="spec-tab-label">${escapeAttr(panel.label)}</label>`,
        `<div class="spec-panel">${panel.body}</div>`,
      ].join(''),
    ),
    '</div>',
  ].join('')
}

function dialogHtml(id: string, body: string): string {
  return [
    `<dialog class="spec-dialog" id="${id}">`,
    '<form method="dialog" class="spec-dialog-close-form">',
    '<button class="spec-dialog-close" aria-label="Close">✕</button>',
    '</form>',
    body,
    '</dialog>',
  ].join('')
}

function openButtonsHtml(opens: Opens, slow: boolean, id: string): string {
  return [
    '<div class="spec-opens">',
    `<a class="spec-open-btn spec-open-primary" href="${escapeAttr(opens.liveUrl)}" target="_blank" rel="noopener">Open in JBrowse Web ↗</a>`,
    desktopLink(opens, id, 'Open in JBrowse Desktop ↗', 'spec-open-btn'),
    '</div>',
    slow
      ? '<p class="spec-rebuild-lead">Large dataset: slow to open.</p>'
      : '',
  ].join('')
}

// Opening the finished view comes first, since most readers want only that;
// the tabs below are the ways to rebuild it from their own data.
function opensHtml(recipe: Recipe, slow: boolean, id: string): string {
  return `${openButtonsHtml(recipe, slow, id)}<p class="spec-rebuild-lead">Or rebuild it from your own data:</p>`
}

export function recipeDialogHtml(
  recipe: Recipe,
  id: string,
  slow = false,
): string {
  return dialogHtml(
    id,
    opensHtml(recipe, slow, id) + tabsHtml(id, panels(recipe, id)),
  )
}

// A link with no session spec has no steps to derive, so its dialog opens the
// view and points the reader at their own files from there
export function openDialogHtml(opens: Opens, id: string, slow = false): string {
  return dialogHtml(
    id,
    `${openButtonsHtml(opens, slow, id)}<p class="spec-rebuild-lead">Or rebuild it from your own data: open the view, then <strong>File → Open track...</strong> for your files.</p>`,
  )
}

export interface RecipeFrame {
  label: string
  recipe: Recipe
  slow: boolean
}

// A figure with several views behind it: one dialog, its view picked by a row
// of chips above the Open buttons, starting on the view the figure shows.
export function framesDialogHtml(
  frames: RecipeFrame[],
  id: string,
  shown: number,
): string {
  return dialogHtml(
    id,
    [
      '<div class="spec-frames" role="radiogroup" aria-label="Which view">',
      ...frames.map(({ label, recipe, slow }, i) =>
        [
          `<input type="radio" name="${id}-frame" id="${id}-f${i}" class="spec-frame-input"${i === shown ? ' checked' : ''}/>`,
          `<label for="${id}-f${i}" class="spec-frame-label">${escapeAttr(label)}</label>`,
          `<div class="spec-frame">${opensHtml(recipe, slow, `${id}-f${i}`)}${tabsHtml(`${id}-f${i}`, panels(recipe, `${id}-f${i}`))}</div>`,
        ].join(''),
      ),
      '</div>',
    ].join(''),
  )
}

// A composed figure none of whose frames is linked on its own: the commands,
// and nothing that would need one session to describe
export function agentDialogHtml(agent: AgentRecipe, id: string): string {
  return dialogHtml(id, tabsHtml(id, [agentPanel(agent)]))
}

export function tourHref(liveUrl: string, tour: string) {
  return `${liveUrl}&tour=${encodeURIComponent(tour)}`
}

// The video's own panel first: what the clip does, as the words it held on
// screen, and the config it pasted. The session panels that follow are the
// figure recipe's, built from the session the clip starts in.
export function videoRecipeDialogHtml(
  opens: Opens,
  id: string,
  video: { steps: string[]; paste?: string; tour?: string; clip?: boolean },
  recipe?: Recipe,
): string {
  // `clip: false` is a `<Tour>`, which has no video to refer to
  const noun = video.clip === false ? 'tour' : 'video'
  // an app that reads the param points out each step; one that does not opens
  // the same session and ignores it
  const href = video.tour ? tourHref(opens.liveUrl, video.tour) : opens.liveUrl
  const walkthrough: Panel = {
    label: noun === 'tour' ? 'Tour' : 'Video',
    kind: 'video',
    body: [
      note(
        `<a href="${escapeAttr(href)}" target="_blank" rel="noopener noreferrer">Open the session the ${noun} starts in ↗</a>${video.tour ? ', where JBrowse points out each of these steps in turn' : ', then take the steps it shows'}:`,
      ),
      `<ol class="spec-steps">${video.steps
        .map(
          step =>
            `<li><span class="spec-step-title">${escapeAttr(step)}</span></li>`,
        )
        .join('')}</ol>`,
      ...(video.paste
        ? [
            note(
              'The track the video adds through the form, as the page above prints it:',
            ),
            copyableBlock(video.paste, 'spec-json'),
          ]
        : []),
    ].join(''),
  }
  return dialogHtml(
    id,
    tabsHtml(id, [walkthrough, ...(recipe ? panels(recipe, id, true) : [])]),
  )
}

// a "steps/recipe" glyph (lucide clipboard-list). The label beside it carries
// the meaning — an icon alone read as decoration and went unclicked — so the
// pair stays muted and the tooltip says the longer form
const RECIPE_ICON =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/></svg>'

export function recipeButtonHtml(
  id: string,
  label = 'Open or rebuild this view',
  title = 'Open this view in JBrowse, or rebuild it from your own data',
): string {
  // no aria-label: the visible text is the accessible name, and an aria-label
  // that differs from it is what voice control tries and fails to match
  return `<button type="button" class="spec-help" data-spec-dialog="${id}" title="${escapeAttr(title)}">${RECIPE_ICON}<span>${escapeAttr(label)}</span></button>`
}
