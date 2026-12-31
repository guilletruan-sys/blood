import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vitest/config'

/** Writes sw.js with the list of files of this build, so that the app opens without a connection. */
function serviceWorker(): Plugin {
  return {
    name: 'service-worker',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = Object.keys(bundle).filter((f) => !/(vietnamese|latin-ext)/.test(f))
      const own = ['manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-mask-512.png', 'icon.svg', 'logo.svg', 'data/catalog.json']
      const list = ['./', ...files.filter((f) => f !== 'index.html'), ...own]
      const source = readFileSync('src/sw.js', 'utf8')
      const hash = createHash('sha256').update(source)
      for (const [name, file] of Object.entries(bundle)) hash.update(name).update(file.type === 'chunk' ? file.code : file.source)
      for (const file of own) hash.update(readFileSync(`public/${file}`))
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: source.replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(list)),
      })
    },
  }
}

export default defineConfig({
  // Relative addresses, so that the app also works in a folder of a site.
  base: './',
  define: { 'import.meta.env.BUILT': JSON.stringify(new Date().toISOString()) },
  plugins: [serviceWorker()],
  build: { chunkSizeWarningLimit: 800 },
})
