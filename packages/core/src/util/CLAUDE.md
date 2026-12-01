# packages/core/src/util

Keep each module's type graph small:

- **Import a plain-data type (`Region`, file locations) from
  `./types/data.ts`**, not `./types/index.ts`, which drags in
  `AbstractSessionModel` and `PluginManager`.
- **Ask for the one session service a module needs** — `types/services.ts`
  (`RpcHost`, `PaletteHost`, `NotificationSink`, `DialogHost`) via
  `sessionServices.ts` — rather than `getSession`, which costs the whole
  application's types.

Two color layouts share the type `number`, and a wrong pairing swaps red and
blue with no error:

- **`color-bits/` is `0xRRGGBBAA`** (`getRed`, `getBlue`); **`colorBits.ts` is
  ABGR**, what GPU instance buffers and `unpackRGBA()` read (`abgrRed`,
  `abgrBlue`).
- `normalizedRgbToABGR` writes opaque alpha only.
- A branded type was declined: an ABGR value read off a `Uint32Array` is a bare
  `number`, so every read would cast.
