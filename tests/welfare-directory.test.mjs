import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');

test('welfare page provides six clearly labeled design placeholders for future partners', () => {
  assert.match(app, /فضاهای آماده برای معرفی و طراحی مجموعه‌های طرف قرارداد/);
  for (const label of ['ورزش و تفریح', 'فروشگاه و خرید', 'درمان و سلامت', 'رستوران و غذا', 'سفر و اقامت', 'آموزش و خدمات']) {
    assert.ok(app.includes(label), `missing welfare placeholder: ${label}`);
  }
  assert.match(app, /جایگاه طراحی و درج مجموعه طرف قرارداد/);
  assert.match(app, /borderStyle: 'dashed'/);
});

test('welfare placeholders do not expose the old partner editor form', () => {
  const section = app.split("page === 'امور رفاهی'")[1]?.split("page === 'بازارچه و آگهی‌ها'")[0] ?? '';
  assert.match(section, /welfare-list/);
  assert.match(section, /welfare-card/);
  assert.doesNotMatch(section, /ثبت قرارداد رفاهی|ذخیره قرارداد|نام مجموعه طرف قرارداد/);
});

test('welfare partner records remain protected by admin-managed database policies', async () => {
  const sql = await readFile(new URL('../supabase/migrations/20261122070000_welfare_partner_edit_audit.sql', import.meta.url), 'utf8');
  assert.match(sql, /create table if not exists public\\.welfare_partner_audit/i);
  assert.match(sql, /using \\(public\\.is_citizen_madani_admin\\(\\)\\)/i);
  assert.match(sql, /security definer[\\s\\S]*?set search_path = ''/i);
  assert.match(sql, /if not public\\.is_citizen_madani_admin\\(\\) then/i);
});
