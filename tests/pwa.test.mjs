import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const manifest = JSON.parse(readFileSync(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8'))
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
const main = readFileSync(new URL('../src/main.tsx', import.meta.url), 'utf8')
const worker = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8')

test('PWA manifest defines a Persian standalone installable app', () => {
  assert.equal(manifest.name, 'شهروند مدنی')
  assert.equal(manifest.lang, 'fa')
  assert.equal(manifest.dir, 'rtl')
  assert.equal(manifest.display, 'standalone')
  assert.ok(manifest.icons.some((icon) => icon.src === '/icons/app-icon-192.png'))
})

test('HTML links the web app manifest and app icon', () => {
  assert.match(html, /rel="manifest" href="\/manifest\.webmanifest"/)
  assert.match(html, /rel="icon"[^>]+href="\/icons\/app-icon-512\.png"/)
})

test('service worker is registered only in production builds', () => {
  assert.match(main, /import\.meta\.env\.PROD/)
  assert.match(main, /serviceWorker\.register\('\/sw\.js'\)/)
})

test('service worker never caches cross-origin or authenticated data requests', () => {
  assert.match(worker, /url\.origin !== self\.location\.origin/)
  assert.match(worker, /url\.pathname\.startsWith\('\/auth\/'\)/)
  assert.match(worker, /url\.pathname\.startsWith\('\/rest\/'\)/)
  assert.match(worker, /url\.pathname\.startsWith\('\/storage\/'\)/)
})
