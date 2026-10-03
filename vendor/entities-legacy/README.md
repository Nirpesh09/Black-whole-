# Vendored legacy `entities` sub-path files (v4.5.0)

`@react-email/render` (all its dist builds) imports the legacy sub-paths
`entities/lib/decode.js`. Whether that file resolves depends entirely on how
npm lays out nested dependencies: the root `node_modules/entities` in this
project is v6 (no `lib/` dir), and the v4 copy only exists *nested* under
`@react-email/render`. Lovable's build sandbox installs dependencies in a way
where that nested path exists at config time but cannot be loaded at bundle
time, which failed every Lovable build since Sept 30 ("Build unsuccessful",
"[UNLOADABLE_DEPENDENCY] Could not load
node_modules/@react-email/render/node_modules/entities/lib/decode.js").

These files are copied verbatim from entities@4.5.0 (MIT) and are only
reachable through the unconditional aliases in `vite.config.ts`, so the app
build never depends on nested node_modules layout again.
