import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8')
const migration = await readFile(new URL('../supabase/migrations/20261122090000_staff_promotions.sql', import.meta.url), 'utf8')
const styles = await readFile(new URL('../src/styles.css', import.meta.url), 'utf8')

test('staff promotions are linked from the employee navigation and management dashboard', () => {
  assert.match(app, /label: 'تبلیغات', icon: Megaphone/)
  assert.match(app, /title="مدیریت تبلیغات"/)
  assert.match(app, /go\('تبلیغات'\)/)
})

test('managers can create, edit, schedule, publish and archive staff promotions', () => {
  for (const token of ['savePromotion', 'beginPromotionEdit', 'setPromotionStatus', 'promotionStartsAt', 'promotionEndsAt', 'image_url', 'destination_url', 'status: \'draft\'']) {
    assert.ok(app.includes(token), `missing promotion capability: ${token}`)
  }
  assert.match(app, /لغو انتشار/)
  assert.match(app, /بایگانی/)
  assert.match(app, /datetime-local/)
})

test('employees see only published promotions inside the configured time window', () => {
  assert.match(migration, /public\.is_citizen_madani_active_employee\(\)/)
  assert.match(migration, /status = 'published'/)
  assert.match(migration, /starts_at is null or starts_at <= now\(\)/)
  assert.match(migration, /ends_at is null or ends_at > now\(\)/)
  assert.match(app, /staffPromotions\.filter\(item => isAdmin \|\| \(item\.status === 'published'/)
})

test('both authorized admins can update promotions while creation remains attributable', () => {
  assert.match(migration, /create policy "Admins create staff promotions"[\s\S]*?created_by = \(select auth\.uid\(\)\)/)
  assert.match(migration, /create policy "Admins update staff promotions"[\s\S]*?using \(public\.is_citizen_madani_admin\(\)\)[\s\S]*?with check \(public\.is_citizen_madani_admin\(\)\)/)
})

test('promotion cards and editor adapt to mobile layouts', () => {
  assert.match(styles, /\.promotion-form/)
  assert.match(styles, /\.promotion-card/)
  assert.match(styles, /@media\(max-width:760px\)\{\.promotion-list/)
})


test('private promotion image URLs refresh before expiry and when the app returns to the foreground', () => {
  assert.match(app, /createSignedUrl\(item\.image_path, 600\)/)
  assert.match(app, /8 \* 60 \* 1000/)
  assert.match(app, /visibilitychange/)
  assert.match(app, /document\.visibilityState === 'visible'/)
  assert.match(app, /clearInterval\(interval\)/)
})


test('managers can explicitly remove an existing private promotion image while editing', () => {
  assert.match(app, /promotionRemoveImage/)
  assert.match(app, /حذف تصویر فعلی هنگام ذخیره/)
  assert.match(app, /image_path: uploadedImagePath \|\| \(promotionRemoveImage \? null : previousImagePath\)/)
  assert.match(app, /previousImagePath && \(uploadedImagePath \|\| promotionRemoveImage\)/)
})


test('managers can inspect an audit trail for promotion creation and edits', () => {
  assert.match(app, /staff_promotion_audit/)
  assert.match(app, /تاریخچه تغییرات/)
  assert.match(app, /promotionAuditLogs/)
  assert.match(app, /limit\(50\)/)
})
