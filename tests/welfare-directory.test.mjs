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
