/**
 * Builds the site into _site/.
 *
 * index.html is the page: its words and structure are edited there. The build
 *   1. downloads the project media (assets/cms/*) from the Polycrayons admin's media library,
 *   2. downloads the film media (assets/films/*) from this repository's "site-media" release and
 *      checks it against the checksum below (the files are too large to keep in git),
 *   3. points the enquiry popup at the enquiry address and sets the analytics ID,
 *   4. bundles the scripts, inlines the stylesheet and applies the launch settings.
 * Anything missing stops the build, so the last good site stays up.
 *
 *   PAYLOAD_URL=https://polycrayons.com npm run build
 *
 * Without PAYLOAD_URL the project media come from a local assets/cms/ folder and the popup is not connected.
 */
import { access, cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { parseHTML } from 'linkedom'
import { build, transform } from 'esbuild'

const OUT = '_site'
const PAYLOAD_URL = process.env.PAYLOAD_URL?.replace(/\/$/, '')
// New film media: upload a new archive to a new release, then change both lines.
const FILMS_URL = 'https://github.com/Vijay-Protos/vizclix/releases/download/site-media-1/films.tar'
const FILMS_SHA256 = '79b8bbd2ce489a88cfe6a4afc71234e7962136ae3960e5c137f245a2bef8b7fd'

await rm(OUT, { recursive: true, force: true })
await mkdir(OUT)
await cp('assets', `${OUT}/assets`, { recursive: true })
let html = await readFile('index.html', 'utf8')

const exists = (p) => access(p).then(() => true, () => false)
const names = (dir) => [...new Set([...html.matchAll(new RegExp(`${dir}/([\\w.-]+)`, 'g'))].map((m) => m[1]))]
async function download(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(url)
      if (!r.ok) throw new Error(`answered ${r.status}`)
      return Buffer.from(await r.arrayBuffer())
    } catch (err) {
      if (attempt === 3) throw new Error(`${url}: ${err.message}`)
      await new Promise((done) => setTimeout(done, attempt * 2000))
    }
  }
}

// ── Project media, from the admin's media library ──
if (PAYLOAD_URL) {
  const files = names('assets/cms')
  await mkdir(`${OUT}/assets/cms`, { recursive: true })
  await Promise.all(files.map(async (f) => writeFile(`${OUT}/assets/cms/${f}`, await download(`${PAYLOAD_URL}/api/vizclix-media/file/${f}`))))
  html = html.replace('<meta name="enquiry-endpoint" content="">', () => `<meta name="enquiry-endpoint" content="${PAYLOAD_URL}/api/vizclix-enquiries/submit">`)
  if (!html.includes('/api/vizclix-enquiries/submit')) throw new Error('build: the enquiry-endpoint tag was not found in index.html')
  console.log(`${files.length} project media files from ${PAYLOAD_URL}`)
}

// ── Film media ──
if (!(await exists(`${OUT}/assets/films`))) {
  const tar = await download(FILMS_URL)
  const sum = createHash('sha256').update(tar).digest('hex')
  if (sum !== FILMS_SHA256) throw new Error(`build: film media checksum is ${sum}, expected ${FILMS_SHA256}`)
  await writeFile(`${OUT}/films.tar`, tar)
  execFileSync('tar', ['-xf', `${OUT}/films.tar`, '-C', `${OUT}/assets`])
  await rm(`${OUT}/films.tar`)
  console.log(`Film media downloaded (${Math.round(tar.length / 1e6)} MB), checksum matches`)
}

// ── Scripts ──
// One tree-shaken, minified ES module graph: main.js plus a chunk per lazily loaded part (3D world,
// night city, grounds, backdrops, film worlds, flight, sound), with only the parts of three.js they
// use. The page no longer needs the import map; three resolves from node_modules (same version).
const { metafile } = await build({
  entryPoints: ['js/main.js'], bundle: true, splitting: true, format: 'esm', minify: true, metafile: true,
  target: 'es2020', outdir: `${OUT}/js`, chunkNames: 'chunks/[name]-[hash]', legalComments: 'none', logLevel: 'warning',
})
html = html.replace(/<script type="importmap">[\s\S]*?<\/script>\n?/, '')
// js/logo.js is part of main.js now; the 3D scene's own files are listed for js/main.js to fetch during the logo
html = html.replace(/<link rel="modulepreload" href="js\/logo\.js">\n?/, '')
const outputs = Object.entries(metafile.outputs)
const withImports = (file, seen = new Set()) => {
  if (seen.has(file)) return seen
  seen.add(file)
  for (const i of metafile.outputs[file].imports) if (i.kind === 'import-statement' && !i.external) withImports(i.path, seen)
  return seen
}
const main = outputs.find(([, o]) => o.entryPoint === 'js/main.js')[0]
const atStart = withImports(main)
const scene = new Set()
for (const [file, o] of outputs) {
  if (o.entryPoint && /(^js\/(drone|scene)\.js|three\.module(\.min)?\.js)$/.test(o.entryPoint)) withImports(file, scene)
}
if (!scene.size) throw new Error('build: the 3D scene files were not found in the bundle')
const local = (f) => f.slice(OUT.length + 1)
html = html.replace('<link rel="modulepreload" href="js/main.js">', () => [
  ...[...atStart].map((f) => `<link rel="modulepreload" href="${local(f)}">`),
  `<meta name="scene-files" content="${[...scene].filter((f) => !atStart.has(f)).map(local).join(' ')}">`,
].join('\n'))
if (!html.includes('name="scene-files"')) throw new Error('build: the main.js preload link was not found in index.html')

// Google Analytics 4: the ID is public by design. GA4_MEASUREMENT_ID="" turns analytics off.
const GA4 = process.env.GA4_MEASUREMENT_ID ?? 'G-L96FZ07QV4'
html = html.replace('<meta name="ga-measurement-id" content="">', () => `<meta name="ga-measurement-id" content="${GA4}">`)
// The stylesheet inline: one less request ahead of the first paint
const css = (await transform(await readFile('css/site.css', 'utf8'), { loader: 'css', minify: true })).code
html = html.replace('<link rel="stylesheet" href="css/site.css">', () => `<style>${css}</style>`)
if (!html.includes('<style>')) throw new Error('build: the stylesheet link was not found in index.html')

// ── Launch switch ──
// Off (the default) leaves the page noindex with github.io URLs.
// VIZCLIX_LAUNCH=1 makes the build output indexable and points every public URL at the real domain.
if (process.env.VIZCLIX_LAUNCH === '1') {
  const HOME = 'https://www.vizclix.com/'
  const { document: doc } = parseHTML(html)
  const must = (sel) => {
    const el = doc.querySelector(sel)
    if (!el) throw new Error(`launch: "${sel}" not found in the built page`)
    return el
  }
  // (a) indexable: drop the robots meta (and any googlebot / X-Robots equivalents)
  for (const el of doc.querySelectorAll('meta[name="robots" i], meta[name="googlebot" i], meta[http-equiv="X-Robots-Tag" i]')) el.remove()
  // (b) canonical, og:url, og:image and JSON-LD on the real domain; the old base is whatever the page used
  const oldBase = must('link[rel="canonical"]').getAttribute('href')
  const move = (u) => (u && u.startsWith(oldBase) ? HOME + u.slice(oldBase.length) : u)
  must('link[rel="canonical"]').setAttribute('href', HOME)
  must('meta[property="og:url"]').setAttribute('content', HOME)
  const og = must('meta[property="og:image"]')
  og.setAttribute('content', move(og.getAttribute('content')))
  const ld = must('script[type="application/ld+json"]')
  const json = JSON.parse(ld.textContent)
  json.url = HOME
  if (json.image) json.image = move(json.image)
  ld.textContent = JSON.stringify(json)
  html = doc.toString()
  // (c) robots.txt and (d) a one-URL sitemap
  await writeFile(`${OUT}/robots.txt`, `User-agent: *\nAllow: /\n\nSitemap: ${HOME}sitemap.xml\n`)
  await writeFile(`${OUT}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${HOME}</loc></url>\n</urlset>\n`)
  console.log('Launch mode: indexable, canonical https://www.vizclix.com/, robots.txt and sitemap.xml written')
}
await writeFile(`${OUT}/index.html`, html)

// ── Every file the page names must be in the build ──
const missing = []
for (const [, ref] of html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/["'|(]((?:assets|js|css|vendor)\/[\w./-]+\.\w+)/g)) if (!(await exists(`${OUT}/${ref}`))) missing.push(ref)
if (missing.length) throw new Error(`build: files named in the page are missing: ${[...new Set(missing)].join(', ')}`)
console.log(`Built: ${(await readdir(`${OUT}/js/chunks`)).length + 1} script files, ${names('assets/films').length} film files`)
