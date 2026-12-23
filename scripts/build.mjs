// Builds the Host half (lib/index.js, ESM for Node) and the Client half
// (client.js, a lazy factory registered with the DSH module loader).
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

await build({
  absWorkingDir: root,
  entryPoints: ['src/client/index.tsx'],
  outfile: 'client.js',
  bundle: true,
  platform: 'browser',
  format: 'cjs',
  target: 'es2022',
  minify: true,
  // React comes from the host page's module table.
  external: ['react'],
  jsx: 'transform',
  banner: { js: `window.__ModuleLoader__.load({ id: ${JSON.stringify(pkg.name)}, factory: (require) => { var module = { exports: {} }; var exports = module.exports;` },
  footer: { js: 'return module.exports; } });' },
  define,
  logLevel: 'info',
})
