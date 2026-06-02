# Provider Design Notes

## promptfoo config field name

`options.config` is the assumed field. When promptfoo loads a native JS provider it calls
`new HuntProvider(options)` where `options.config` contains the YAML `config:` block and
`options.id` contains the YAML `id:` string. The constructor handles both: it reads
`options.config.claudeBin` / `options.config.timeoutSec` and falls back to `options.id` for
the stable provider id. **Velo should verify this in the first live promptfoo run** — if the
field name is wrong the constructor will silently use defaults (`claude`, 420s).

## `initTempRepo` injectable exec seam

`initTempRepo(seedDir, execFn?)` accepts an optional `execFn` argument (same shape as
`spawnSync` wrapper) so unit tests can stub git without touching the filesystem. The default
executor is the module-internal `_defaultExec` (uses `spawnSync`). This seam is tested in
`provider.test.mjs` ("accepts a custom execFn").

## Preflight is per-call, not cached

`veloPluginPreflight` runs on every `callApi` invocation. This is intentional (avoids stale
state if the plugin is disabled between scenario runs). The call is cheap (~50ms) and promptfoo
runs scenarios sequentially by default. If parallelism becomes a concern, memoize the result
in the provider constructor.

## Timeout cleanup behaviour

On timeout the temp dir is left on disk for post-mortem debugging (the `settle` call with
`isTimeout=true` skips `rmSync`). On all other exits (normal, error, ENOENT) the temp dir is
cleaned up best-effort. This matches D6 build-note intent.

## stderr is never merged into stdout

`--verbose` writes Claude's tool-use diagnostics to stderr; merging it would corrupt the
NDJSON stream. The provider captures stderr separately and only includes a 500-char snippet of
it in `{error}` messages (never in `{output}`).
