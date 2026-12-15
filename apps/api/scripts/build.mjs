// Bundles the API into one ES module: dist/server.mjs.
//
// Why bundle: the workspace packages (@routepilot/shared, content-quality,
// content-model) are TypeScript source. Vercel's Node builder compiles the
// entry with its own TypeScript settings and does not bundle (see
// docs/deployment.md). Bundling here makes the deployed code exactly what CI
// built and tested: our tsconfig, our esbuild version, no surprises.
//
// npm dependencies stay external (plain `import "fastify"`): Vercel traces
// them from node_modules, and Vercel's Fastify detection looks for that import.
//
// Usage: node scripts/build.mjs [--with-space-app]
//   --with-space-app  embeds the built Space App (apps/space-app/dist) in the
//                     bundle by replacing src/modules/space-app/assets.ts.
//                     Run `pnpm --filter @routepilot/space-app build` first.
import { readdir, readFile, rm } from 'node:fs/promises'
import { dirname, extname, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'))
const external = Object.keys(pkg.dependencies).filter((name) => !name.startsWith('@routepilot/'))

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
}

/** Replaces assets.ts with a module that holds every file of the built Space App. */
async function embedSpaceApp() {
  const distDir = resolve(root, '../space-app/dist')
  const entries = await readdir(distDir, { recursive: true, withFileTypes: true }).catch(() => {
    throw new Error('apps/space-app/dist is missing: build the Space App first')
  })
  const files = []
  for (const entry of entries.filter((e) => e.isFile())) {
    const file = resolve(entry.parentPath, entry.name)
    const contentType = CONTENT_TYPES[extname(file)]
    if (!contentType) throw new Error(`No content type for ${file}`)
    files.push({
      path: '/' + relative(distDir, file).split(sep).join('/'),
      contentType,
      body: (await readFile(file)).toString('base64'),
    })
  }
  if (!files.some((file) => file.path === '/index.html')) {
    throw new Error('apps/space-app/dist has no index.html')
  }
  console.log(`Embedding ${files.length} Space App files`)
  return {
    name: 'embed-space-app',
    setup(builder) {
      builder.onLoad({ filter: /[\\/]src[\\/]modules[\\/]space-app[\\/]assets\.ts$/ }, () => ({
        loader: 'js',
        contents: `const files = ${JSON.stringify(files)};
export function spaceAppAssets() {
  return files.map((file) => ({ ...file, body: Buffer.from(file.body, 'base64') }));
}`,
      }))
    },
  }
}

const plugins = process.argv.includes('--with-space-app') ? [await embedSpaceApp()] : []

await rm(resolve(root, 'dist'), { recursive: true, force: true })
const result = await build({
  entryPoints: [resolve(root, 'src/server.ts')],
  outfile: resolve(root, 'dist/server.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  external,
  sourcemap: true,
  // Maps point to file and line; the sources themselves are not shipped.
  sourcesContent: false,
  metafile: true,
  plugins,
  logLevel: 'warning',
  // Bundled CommonJS code (if any) may call require(); ESM has none by default.
  banner: {
    js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);",
  },
})

const bytes = Object.values(result.metafile.outputs).reduce((sum, out) => sum + out.bytes, 0)
console.log(`dist/server.mjs written (${Math.round(bytes / 1024)} KB with source map)`)
