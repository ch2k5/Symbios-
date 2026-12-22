// Lists French texts without an Arabic version, unused entries, and lost {parameters}.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const files = readdirSync('src', { recursive: true }).filter((f) => /\.tsx?$/.test(f) && !/ar\.ts$/.test(f))
const used = new Set()
for (const file of files) {
  const text = readFileSync(join('src', file), 'utf8')
  for (const m of text.matchAll(/\bt\(\s*'([^']+)'/g)) used.add(m[1])
  for (const m of text.matchAll(/\bt\([^'()]*\?[^']*'([^']+)' : '([^']+)'\)/g)) used.add(m[1]).add(m[2])
  // Dictionaries of words: labels.ts, NOTE and ALERT
  for (const block of text.matchAll(/(?:: Words|Record<string, string>) = \{((?:\n[\s\S]*?\n(?=\}))|[^\n]*)\}?/g))
    for (const m of block[1].matchAll(/:\s*'([^']+)'/g)) used.add(m[1])
  for (const m of text.matchAll(/DAYS = \[([^\]]+)\]/g)) for (const d of m[1].matchAll(/'([^']+)'/g)) used.add(d[1])
}
used.add('En retard')
const { ar } = await import('../src/lib/ar.ts')
const missing = [...used].filter((k) => !ar[k])
const unused = Object.keys(ar).filter((k) => !used.has(k))
const holes = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join()
const broken = Object.entries(ar).filter(([k, v]) => holes(k) !== holes(v)).map(([k]) => k)
if (process.argv.includes('--list')) console.log(missing.join('\n'))
else console.log({ texts: used.size, missing, unused, broken })
process.exitCode = missing.length || broken.length ? 1 : 0
