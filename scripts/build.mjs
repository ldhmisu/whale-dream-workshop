// Builds the Host half (lib/index.js, ESM for Node), the simulation worker,
// and the Client half (client.js, a lazy factory registered with the DSH module
// loader) with the worker source baked in.
import { build } from 'esbuild'
import { readFile } from 'node:fs/promises'

const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
const root = new URL('..', import.meta.url).pathname
const define = { __WDW_VERSION__: JSON.stringify(pkg.version) }

await build({
  absWorkingDir: root,
  entryPoints: ['src/host/index.ts'],
  outfile: 'lib/index.js',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  // DSH packages must be the running installation's instances, never a bundled copy.
  external: ['@deepseek-ai/*'],
  // `ws` is CommonJS and calls require() for Node built-ins.
  banner: { js: "import { createRequire as __wdwCreateRequire } from 'node:module';\nconst require = __wdwCreateRequire(import.meta.url);" },
  define,
  logLevel: 'info',
})

// The worker has to start from a blob, so the page build carries its source as a string.
const worker = await build({
  absWorkingDir: root,
  entryPoints: ['packages/client/src/sim-worker.ts'],
  bundle: true,
  platform: 'browser',
  format: 'iife',
  target: 'es2022',
  minify: true,
  write: false,
  logLevel: 'warning',
})

await build({
  absWorkingDir: root,
  entryPoints: ['packages/client/src/index.tsx'],
  outfile: 'client.js',
  bundle: true,
  platform: 'browser',
  format: 'cjs',
  target: 'es2022',
  minify: true,
  // React comes from the host page's module table.
  external: ['react'],
  jsx: 'transform',
  // 资产 SVG 以文本形式内联，运行时再光栅化成纹理（见 packages/client/src/art.ts）。
  loader: { '.svg': 'text' },
  banner: { js: `window.__ModuleLoader__.load({ id: ${JSON.stringify(pkg.name)}, factory: (require) => { var module = { exports: {} }; var exports = module.exports;` },
  footer: { js: 'return module.exports; } });' },
  define: { ...define, __WDW_WORKER_SRC__: JSON.stringify(worker.outputFiles[0].text) },
  logLevel: 'info',
})
