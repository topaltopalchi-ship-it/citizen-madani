import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');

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
