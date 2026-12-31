import { readFileSync } from 'node:fs'
import { setCatalog } from '../src/catalog'

// The tests run without a browser.
const kept = new Map<string, string>()
globalThis.localStorage = {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
  clear: () => kept.clear(),
  key: () => null,
  length: 0,
}
export const raw = JSON.parse(readFileSync('public/data/catalog.json', 'utf8'))
setCatalog(raw)
