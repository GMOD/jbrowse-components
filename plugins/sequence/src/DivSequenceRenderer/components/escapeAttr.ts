const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
}

/**
 * A theme color as an attribute value. The palette comes from the config, which
 * anyone can write and link to, and these components join their SVG as text.
 */
export function escapeAttr(color: unknown) {
  return String(color).replaceAll(/[&<>"]/g, c => ENTITIES[c]!)
}
