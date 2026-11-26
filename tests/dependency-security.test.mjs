import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const packageJson = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const workflow = readFileSync(new URL('../.github/workflows/build.yml', import.meta.url), 'utf8')

test('spreadsheet dependency uses the pinned patched SheetJS distribution', () => {
  assert.equal(packageJson.dependencies.xlsx, 'https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz')
  assert.doesNotMatch(packageJson.dependencies.xlsx, /latest/i)
})

test('CI audits installed dependencies and blocks high or critical findings', () => {
  assert.match(workflow, /npm audit --json/)
  assert.match(workflow, /\["high", "critical"\]/)
  assert.match(workflow, /process\.exitCode = 1/)
})

test('CI still runs the full build and local database security checks', () => {
  assert.match(workflow, /npm run build/)
  assert.match(workflow, /supabase db reset/)
  assert.match(workflow, /supabase db advisors --type security --fail-on error/)
  assert.match(workflow, /supabase test db/)
})
