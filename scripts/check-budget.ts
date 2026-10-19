import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

// UI-SPEC P-1: initial JavaScript on / is at most 250 KB gzip (kB as Vite reports it).
const BUDGET = 250_000

const html = readFileSync('dist/index.html', 'utf8')
const files = [...html.matchAll(/(?:src|href)="\/(assets\/[^"]+\.js)"/g)].map((match) => match[1])
if (files.length === 0) throw new Error('No scripts in dist/index.html. Run npm run build first.')

const bytes = files.reduce((sum, file) => sum + gzipSync(readFileSync(`dist/${file}`)).length, 0)
const kb = (n: number) => `${(n / 1000).toFixed(1)} kB`
console.log(`Initial JS on /: ${kb(bytes)} gzip in ${files.length} file(s), budget ${kb(BUDGET)}`)
if (bytes > BUDGET) {
  console.error('Over the P-1 budget.')
  process.exit(1)
}
