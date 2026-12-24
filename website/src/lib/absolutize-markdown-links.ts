// Raw doc markdown references other pages/images with root-relative URLs like
// `/docs/...` or `/img/...` (the base path and origin are added at render
// time), and the generated reference pages link each other as `../basetrack`,
// relative to the page's own URL. When the page is copied for pasting elsewhere
// (e.g. into an LLM), rewrite both to fully-qualified URLs so the links stay
// valid off-site. `pagePath` is the page's URL path (`/docs/config/bamadapter`);
// pages are served with a trailing slash, so `..` is the page's directory.
export function absolutizeMarkdownLinks(
  markdown: string,
  origin: string,
  pagePath: string,
) {
  const resolve = (href: string) => {
    const { pathname, search, hash } = new URL(
      href,
      `https://localhost${pagePath.replace(/\/*$/, '/')}`,
    )
    return `${origin}${pathname}${search}${hash}`
  }
  const rewrite = (_: string, before: string, href: string) =>
    `${before}${href.startsWith('/') ? `${origin}${href}` : resolve(href)}`
  return markdown
    .replaceAll(/(\]\(\s*)(\/(?!\/)[^)\s]*|\.\.?\/[^)\s]*)/g, rewrite)
    .replaceAll(
      /^(\s*\[[^\]]+\]:\s+)(\/(?!\/)\S*|\.\.?\/\S*)/gm,
      rewrite,
    )
}
