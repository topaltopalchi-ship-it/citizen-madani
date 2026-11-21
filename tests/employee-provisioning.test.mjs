import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const migration = readFileSync(new URL('../supabase/migrations/20261122150000_pending_employee_accounts.sql', import.meta.url), 'utf8')
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8')

test('new Auth users receive inactive employee profiles pending manager review', () => {
  assert.match(migration, /create or replace function public\.create_employee_profile\(\)/)
  assert.match(migration, /insert into public\.employee_profiles\s*\(id,\s*display_name,\s*is_active\)/)
  assert.match(migration, /false\s*\)\s*on conflict\s*\(id\) do nothing/i)
})

test('the existing manager workflow can activate reviewed employee accounts', () => {
  assert.match(app, /const toggleEmployeeActive = async \(employee: Profile\)/)
  assert.match(app, /employee_profiles'\)\.update\(\{ is_active: nextActive \}\)/)
  assert.match(app, /حساب کارمند فعال شد/)
  assert.match(readme, /حساب تازه‌ساخته‌شده تا زمان بررسی و فعال‌سازی مدیر/)
})

test('the migration does not rewrite existing employee profile statuses', () => {
  assert.doesNotMatch(migration, /update public\.employee_profiles/i)
  assert.match(migration, /on conflict \(id\) do nothing/i)
})
