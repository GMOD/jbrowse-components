import { addRelativeUris } from '@jbrowse/core/util/addRelativeUris'

/**
 * A hosted config with its relative uris based on where it was served from,
 * after any redirect. One that changed the query went to signed storage, which
 * serves that one file and has nothing beside it, so the url asked for stays
 * the base.
 */
export async function fetchConfigJson<T>(url: string) {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(
      `HTTP ${response.status} fetching ${url}: ${await response.text().catch(() => '')}`,
    )
  }
  const config = (await response.json()) as Record<string, unknown>
  const requested = new URL(url)
  const served = new URL(response.redirected ? response.url : url)
  addRelativeUris(
    config,
    served.search === requested.search ? served : requested,
  )
  return config as T
}
