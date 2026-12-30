# color-bits (vendored)

Vendored from [color-bits](https://github.com/romgrk/color-bits) v1.1.1 by
romgrk.

Converted from CommonJS to ESM TypeScript. Vendored to avoid source map issues
with the npm package's compiled build output.

Trimmed to what the tree calls, so upstream's export list is longer than this
one. What went is the accessors and formatters with no caller: a `Color` here is
`0xRRGGBBAA` and `../colorBits.ts`'s is ABGR, both a bare `number`, so an unused
one is one more thing to pair with the wrong layout and silently swap red and
blue. `convert.ts` is left whole — it is Chromium's conversion table, it speaks
in normalized triples rather than packed colors, and its unused halves are the
inverses of pairs `parse.ts` uses.

## License

ISC License (also MIT-compatible and effectively public domain for practical
purposes).

Original package: https://github.com/romgrk/color-bits Original license: ISC

The `convert.ts` file contains code derived from:

> Copyright 2022 The Chromium Authors. All rights reserved. Use of this source
> code is governed by a BSD-style license. Source:
> https://github.com/ChromeDevTools/devtools-frontend/blob/c51201e6ee70370f7f1ac8a1a49dca7d4561aeaa/front_end/core/common/ColorConverter.ts
