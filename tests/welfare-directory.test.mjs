import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');

test('welfare partner edits are admin-only RPC operations with immutable owner and audit history', async () => {
  const sql = await readFile(new URL('../supabase/migrations/20261122070000_welfare_partner_edit_audit.sql', import.meta.url), 'utf8');
  assert.match(sql, /create table if not exists public\.welfare_partner_audit/i);
  assert.match(sql, /alter table public\.welfare_partner_audit enable row level security/i);
  assert.match(sql, /using \(public\.is_citizen_madani_admin\(\)\)/i);
  assert.match(sql, /create or replace function public\.audit_welfare_partner_changes\(\)[\s\S]*?security definer[\s\S]*?set search_path = ''/i);
  assert.match(sql, /after update on public\.welfare_partners/i);
  assert.match(sql, /create or replace function public\.update_welfare_partner\([\s\S]*?security definer[\s\S]*?set search_path = ''/i);
  assert.match(sql, /if not public\.is_citizen_madani_admin\(\) then/i);
  assert.match(sql, /revoke all on function public\.update_welfare_partner/i);
  assert.match(sql, /grant execute on function public\.update_welfare_partner[\s\S]*?to authenticated/i);
  assert.doesNotMatch(sql, /set created_by\s*=/i);
});

test('welfare directory searches partner name, description, offer and location fields', () => {
  assert.match(app, /\[welfareSearch, setWelfareSearch\] = useState\(''\)/);
  assert.match(app, /item\.name, item\.description, item\.offer_details \|\| '', item\.installment_terms \|\| '', item\.address \|\| '', item\.city \|\| ''/);
  assert.match(app, /searchable\.includes\(query\)/);
  assert.match(app, /aria-label="جست‌وجوی امور رفاهی"/);
});

test('welfare directory filters by category and benefit type', () => {
  assert.match(app, /welfareCategoryFilter === 'all' \|\| item\.category === welfareCategoryFilter/);
  assert.match(app, /\[welfareBenefitFilter, setWelfareBenefitFilter\] = useState\('all'\)/);
  assert.match(app, /welfareBenefitFilter === 'all' \|\| item\.benefit_type === welfareBenefitFilter/);
  assert.match(app, /aria-label="فیلتر نوع امتیاز رفاهی"/);
});

test('welfare filters can be cleared together', () => {
  assert.match(app, /setWelfareSearch\(''\);setWelfareCategoryFilter\('all'\);setWelfareBenefitFilter\('all'\)/);
  assert.match(app, /پاک‌کردن فیلترها/);
});

test('visible welfare directory applies publication and expiry rules once', () => {
  assert.match(app, /const visibleWelfarePartners = useMemo\(\(\) => filteredWelfarePartners\.filter/);
  assert.match(app, /item\.status === 'published' && \(!item\.ends_at \|\| new Date\(item\.ends_at\)\.getTime\(\) > Date\.now\(\)\)/);
  assert.match(app, /\[filteredWelfarePartners, isAdmin\]\)/);
  assert.equal((app.match(/filteredWelfarePartners\.filter\(item=>isAdmin/g) || []).length, 0);
  assert.match(app, /visibleWelfarePartners\.map\(item=>/);
});

test('welfare directory shows result count and a filter-specific empty state', () => {
  assert.match(app, /\{visibleWelfarePartners\.length\} مورد/);
  assert.match(app, /با فیلترهای انتخاب‌شده موردی پیدا نشد/);
  assert.match(app, /عبارت جست‌وجو یا دسته‌بندی را تغییر دهید/);
});

test('welfare audit history is fetched only by admins and rendered per partner', () => {
  assert.match(app, /if \(!isAdmin\) return[\s\S]{0,180}welfareAuditOpen/);
  assert.match(app, /from\('welfare_partner_audit'\)/);
  assert.match(app, /\.eq\('partner_id', partnerId\)\.order\('created_at', \{ ascending: false \}\)\.limit\(50\)/);
  assert.match(app, /تاریخچه تغییرات قرارداد/);
  assert.match(app, /شناسه مدیر:/);
  assert.match(app, /welfareAuditLogs\[item\.id\]\.map\(log=>/);
});

test('welfare status changes use an admin-only RPC and show operational counts', async () => {
  const sql = await readFile(new URL('../supabase/migrations/20261122080000_welfare_partner_status_rpc.sql', import.meta.url), 'utf8');
  assert.match(sql, /create or replace function public[.]set_welfare_partner_status[(][\s\S]*?security definer[\s\S]*?set search_path = ''/i);
  assert.match(sql, /if not public[.]is_citizen_madani_admin[(][)] then/i);
  assert.match(sql, /p_status is null or p_status not in [(]'draft', 'published', 'archived'[)]/i);
  assert.match(sql, /revoke all on function public[.]set_welfare_partner_status[(]uuid, text[)] from public, anon/i);
  assert.match(sql, /grant execute on function public[.]set_welfare_partner_status[(]uuid, text[)] to authenticated/i);
  assert.match(app, /supabase[.]rpc[(]'set_welfare_partner_status'/);
  assert.match(app, /welfarePartnerStats/);
  assert.match(app, /فعال و معتبر/);
  assert.match(app, /منقضی‌شده/);
  assert.match(app, /بایگانی‌شده/);
});

test('welfare audit cache is invalidated after edits and status changes', () => {
  assert.match(app, /delete next\[welfareEditingId\]/);
  assert.match(app, /delete next\[item\.id\]/);
});
