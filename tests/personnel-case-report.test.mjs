import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8')

test('administrative case module and its data operations are fully absent from the app', () => {
  assert.doesNotMatch(app, /personnelCases|PersonnelCase|personnel_cases|personnel_case_events|assign_personnel_case|process_personnel_case|پرونده‌های اداری|گزارش-پرونده‌های-اداری/)
})
