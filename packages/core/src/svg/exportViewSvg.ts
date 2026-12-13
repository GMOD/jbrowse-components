import type { SvgRasterCanvasOpts } from '../util/createSvgRasterCanvas.ts'
import type React from 'react'

/** What every view's `exportSvg` accepts. A view with more extends it. */
export interface ViewExportSvgOptions extends SvgRasterCanvasOpts {
  rasterizeLayers?: boolean
  format?: 'svg' | 'png'
  filename?: string
  /**
   * Whether to hand the result to the browser's download path. Default true,
   * which is the dialog. False returns the markup and writes nothing — the
   * caller has somewhere of its own to put it, and a download it did not ask
   * for would land beside that under a name it did not choose.
   */
  save?: boolean
  /**
   * Whether to tell the user which tracks the export left out. Default true;
   * false for an export nobody reads as a figure, such as a session thumbnail.
   */
  announceSkipped?: boolean
  Wrapper?: React.FC<{ children: React.ReactNode }>
  /** a named theme; the session's active one when absent */
  themeName?: string
  fontFamily?: string
  /** Cancels the export: it rejects with the signal's reason and saves nothing */
  signal?: AbortSignal
}

/**
 * The body of every view's `exportSvg` action: load the view's lazy
 * `renderToSvg`, render, save unless `save: false` or the signal aborted, and
 * return the markup.
 */
export async function exportViewSvg<V, O extends ViewExportSvgOptions>(
  view: V,
  opts: O,
  load: () => Promise<{
    renderToSvg: (view: V, opts: O) => Promise<string>
  }>,
) {
  const { renderToSvg } = await load()
  const html = await renderToSvg(view, opts)
  opts.signal?.throwIfAborted()
  if (opts.save !== false) {
    const { saveSvgAsImage } = await import('./saveSvgAsImage.ts')
    await saveSvgAsImage(html, opts)
  }
  return html
}

let exportQueue: Promise<unknown> = Promise.resolve()

/**
 * Runs `work` once every export queued before it has settled. An export that
 * lays the live view out for itself, at another width or in another font,
 * queues here, so the layout each one puts back is the screen's.
 */
export function queueExport<T>(work: () => Promise<T>) {
  const run = exportQueue.then(work)
  exportQueue = run.catch(() => undefined)
  return run
}
