import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const config = JSON.parse(fs.readFileSync(new URL('../capacitor.config.json', import.meta.url), 'utf8'))
const workflow = fs.readFileSync(new URL('../.github/workflows/build.yml', import.meta.url), 'utf8')
const readme = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8')

test('Capacitor Android runtime and CLI are declared', () => {
  assert.ok(pkg.dependencies['@capacitor/core'])
  assert.ok(pkg.dependencies['@capacitor/android'])
  assert.ok(pkg.devDependencies['@capacitor/cli'])
})

test('Android app has a stable package id and uses built local web assets', () => {
  assert.match(config.appId, /^[a-zA-Z][a-zA-Z0-9]*(\\.[a-zA-Z][a-zA-Z0-9]*)+$/)
  assert.equal(config.webDir, 'dist')
  assert.equal(config.appName, 'شهروند مدنی')
})

test('CI builds and uploads a debug APK only after the web build succeeds', () => {
  assert.match(workflow, /android-debug-apk:[\\s\\S]*?needs: build/)
  assert.match(workflow, /npx cap add android/)
  assert.match(workflow, /npx cap sync android/)
  assert.match(workflow, /gradlew assembleDebug/)
  assert.match(workflow, /citizen-madani-android-debug/)
  assert.match(workflow, /app-debug\\.apk/)
})

test('documentation distinguishes internal debug APK from signed release', () => {
  assert.match(readme, /نسخه آزمایشی اندروید/)
  assert.match(readme, /امضای انتشار/)
})
