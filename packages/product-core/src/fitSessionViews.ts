import { isPlainObject } from '@jbrowse/core/util'
import {
  asModelType,
  getPropertyMembers,
  unwrapType,
} from '@jbrowse/mobx-state-tree'

import type { IAnyType } from '@jbrowse/mobx-state-tree'

function propertiesOf(type: IAnyType | undefined): Record<string, IAnyType> {
  const model = type && asModelType(unwrapType(type))
  return model ? getPropertyMembers(model).properties : {}
}

function typeNames(views: unknown[]) {
  return views
    .map(v =>
      isPlainObject(v) && typeof v.type === 'string' ? v.type : 'unknown',
    )
    .join(', ')
}

function widgetsOn(viewId: unknown, widgets: unknown) {
  return isPlainObject(widgets)
    ? Object.fromEntries(
        Object.entries(widgets).filter(
          ([, w]) =>
            !isPlainObject(w) ||
            typeof w.view !== 'string' ||
            w.view === viewId,
        ),
      )
    : widgets
}

/**
 * An app session holds `views` and a single-view embed's holds one `view`.
 * Returns the snapshot in the shape `sessionModelType` holds, and a message
 * naming the views an embed has no room for. A drawer widget on one of those
 * goes with it.
 */
export function fitSessionViews(
  snapshot: Record<string, unknown>,
  sessionModelType: IAnyType,
): { snapshot: Record<string, unknown>; message?: string } {
  const properties = propertiesOf(sessionModelType)
  const { view, views, ...rest } = snapshot
  if (properties.views && isPlainObject(view) && !Array.isArray(views)) {
    return { snapshot: { ...rest, views: [view] } }
  }
  if (properties.view && Array.isArray(views) && !isPlainObject(view)) {
    const { value: shownType } = propertiesOf(properties.view)
      .type as unknown as { value: string }
    const shown = (views as unknown[])
      .filter(isPlainObject)
      .find(v => v.type === shownType)
    const others = (views as unknown[]).filter(v => v !== shown)
    if (!shown) {
      throw new Error(
        `This session has no ${shownType}, the only view this page can show${
          others.length > 0 ? `. It has: ${typeNames(others)}` : ''
        }`,
      )
    }
    return {
      snapshot: {
        ...rest,
        ...(rest.widgets ? { widgets: widgetsOn(shown.id, rest.widgets) } : {}),
        view: shown,
      },
      message:
        others.length > 0
          ? `This page shows one view, so it left out ${others.length} other${others.length > 1 ? 's' : ''} in this session: ${typeNames(others)}`
          : undefined,
    }
  }
  return { snapshot }
}
