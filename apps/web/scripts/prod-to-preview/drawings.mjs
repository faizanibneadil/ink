// Renders the notes' Excalidraw drawings to SVG in Chrome (Excalidraw needs a browser). The drawing itself is embedded
// in the SVG, so opening the file in Excalidraw makes it editable again.
import { build } from 'esbuild'
import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, extname, join } from 'node:path'
import { chromium } from 'playwright-core'

const TYPES = { '.css': 'text/css', '.html': 'text/html', '.js': 'text/javascript', '.woff2': 'font/woff2' }

const ENTRY = `
import { exportToSvg } from '@excalidraw/excalidraw'
window.toSvg = async (scene) => {
  const svg = await exportToSvg({
    elements: scene.elements.filter((element) => !element.isDeleted), files: scene.files ?? {}, exportPadding: 16,
    appState: { ...scene.appState, exportBackground: true, exportEmbedScene: true, viewBackgroundColor: scene.appState?.viewBackgroundColor || '#ffffff' },
  })
  return { svg: svg.outerHTML, w: Number(svg.getAttribute('width')) }
}
window.ready = true`

export const renderDrawings = async (notes) => {
  const root = mkdtempSync(join(tmpdir(), 'drawings-'))
  await build({
    bundle: true, define: { 'import.meta.env': '{"PROD":true}', 'process.env.NODE_ENV': '"production"' }, format: 'esm',
    loader: { '.woff2': 'file' }, logLevel: 'error', outfile: join(root, 'entry.js'),
    stdin: { contents: ENTRY, resolveDir: process.cwd() },
  })
  cpSync(join(dirname(createRequire(join(process.cwd(), 'x.js')).resolve('@excalidraw/excalidraw')), 'fonts'), join(root, 'fonts'), { recursive: true })
  writeFileSync(join(root, 'index.html'), '<!doctype html><script>window.EXCALIDRAW_ASSET_PATH="/"</script><script type=module src=/entry.js></script>')
  const missing = []
  const server = createServer((request, response) => {
    const path = decodeURIComponent(new URL(request.url, 'http://x').pathname)
    const file = join(root, path === '/' ? 'index.html' : path)
    if (!existsSync(file)) { if (path !== '/favicon.ico') missing.push(path); return response.writeHead(404).end() }
    response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'text/plain' }).end(readFileSync(file))
  })
  await new Promise((resolve) => server.listen(0, resolve))
  const browser = await chromium.launch(process.env.CI ? { channel: 'chrome' } : { executablePath: '/opt/pw-browsers/chromium' })
  try {
    const page = await browser.newPage()
    await page.goto(`http://localhost:${server.address().port}/`)
    await page.waitForFunction('window.ready')
    const drawings = {}
    for (const note of notes) {
      for (const [i, node] of note.note.root.children.entries()) {
        if (node.type === 'excalidraw') drawings[`${note.id}:${i}`] = await page.evaluate((data) => window.toSvg(JSON.parse(data)), node.data)
      }
    }
    if (missing.length) throw new Error(`Missing drawing files: ${[...new Set(missing)]}`)
    return drawings
  } finally {
    await browser.close()
    server.close()
  }
}
