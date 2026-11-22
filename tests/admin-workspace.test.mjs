import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
const styles = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8')

test('management workspace is available only through the admin role', () => {
  assert.match(app, /const isAdmin = profile\?\.role === 'admin'/)
  assert.ok(app.includes("{page === 'مدیریت سامانه' &&"))
  assert.ok(app.includes('دسترسی مدیریتی ندارید'))
  assert.ok(app.includes("...(isAdmin ? [{ label: 'مدیریت سامانه' as Page, icon: ShieldCheck }] : [])"))
})

test('authorized managers can switch between management and employee home', () => {
  assert.match(app, /page === 'مدیریت سامانه' \? 'خانه' : 'مدیریت سامانه'/)
  assert.match(app, /رفتن به نسخه کارکنان/)
})

test('management workspace links to existing administration modules', () => {
  for (const page of ['مدیریت کارکنان', 'مدیریت درخواست‌ها', 'اطلاعیه‌ها', 'امور رفاهی', 'بازارچه و آگهی‌ها', 'حقوق و کارانه', 'سجل فعالیت‌ها']) {
    assert.ok(app.includes(`go('${page}')`), `missing management shortcut: ${page}`)
  }
})

test('management workspace does not expose the removed administrative case module', () => {
  assert.doesNotMatch(app, /پرونده‌های اداری|go\('پرونده‌های اداری'\)/)
})

test('management workspace has responsive visual styling', () => {
  assert.match(styles, /\.admin-workspace-panel/)
  assert.match(styles, /\.admin-workspace-grid/)
  assert.match(styles, /@media\(max-width:650px\)[\s\S]*?\.admin-mode-toggle/)
})


test('management workspace shows live operational summary cards', () => {
  assert.match(app, /className="stats-grid admin-workspace-stats"/)
  assert.match(app, /value=\{String\(activeEmployeeCount\)\}/)
  assert.match(app, /value=\{String\(pendingExchangeRequests\.length\)\}/)
  assert.match(app, /value=\{String\(publishedAnnouncementCount\)\}/)
  assert.match(app, /value=\{String\(unreadNotificationCount\)\}/)
  assert.match(app, /بر اساس فهرست بارگذاری‌شده/)
})


test('authorized managers can edit portal identity, homepage copy and contact details', () => {
  assert.match(app, /className="portal-settings-form"/);
  assert.match(app, /savePortalSettings/);
  assert.match(app, /update_portal_settings/);
  assert.match(app, /portalSettings\?\.app_name/);
  assert.match(app, /portalSettings\?\.welcome_title/);
  assert.match(app, /portalSettings\?\.welcome_message/);
  assert.match(app, /portalContactPhone/);
  assert.match(app, /portalContactEmail/);
  assert.match(app, /portalContactAddress/);
  assert.match(styles, /\.portal-settings-grid/);
});


test('employees see administrator-configured support contact details on the homepage', () => {
  assert.match(app, /portal-contact-card/);
  assert.match(app, /راه‌های ارتباط با پشتیبانی/);
  assert.match(app, /mailto:/);
  assert.match(app, /tel:/);
  assert.match(styles, /\.portal-contact-card/);
});


test('portal settings change history is visible only in the management workspace and refreshes after saves', () => {
  assert.match(app, /type PortalSettingsAudit/);
  assert.match(app, /from\('portal_settings_audit'\)/);
  assert.match(app, /setPortalSettingsAudit\(auditData as PortalSettingsAudit\[\]\)/);
  assert.match(app, /className="portal-settings-audit"/);
  assert.match(app, /تاریخچه تغییرات تنظیمات/);
  assert.match(app, /شناسه مدیر/);
  assert.match(app, /قبل:/);
  assert.match(app, /بعد:/);
  assert.match(styles, /\.portal-settings-audit-changes/);
  assert.match(styles, /@media\(max-width:650px\)[\s\S]*?\.portal-settings-audit-changes/);
});
