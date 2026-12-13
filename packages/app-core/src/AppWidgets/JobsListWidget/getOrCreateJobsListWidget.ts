import type { JobsListModel } from './model.ts'
import type { SessionWithWidgets } from '@jbrowse/core/util'

/**
 * Get the singleton JobsList widget for a session, creating it if absent. The
 * widget map is untyped (`Widget`), so the result is cast to the concrete
 * model that AppWidgetsPlugin registers.
 *
 * @deprecated JBrowse itself reports long work with `session.notifyProgress`,
 * a toast that leaves the drawer alone. The Jobs list stays for the plugins
 * that drive it (Apollo).
 */
export function getOrCreateJobsListWidget(session: SessionWithWidgets) {
  const existing = session.widgets.get('JobsList')
  return (existing ??
    session.addWidget('JobsListWidget', 'JobsList')) as JobsListModel
}
