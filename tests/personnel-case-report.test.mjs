import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');

test('personnel case reports filter by creation date and assigned handler', () => {
  assert.match(app, /const filteredPersonnelCases = personnelCases\.filter/);
  assert.match(app, /createdDate >= personnelCaseFrom/);
  assert.match(app, /createdDate <= personnelCaseTo/);
  assert.match(app, /personnelCaseAssigneeFilter === 'unassigned'/);
  assert.match(app, /personnelCaseHandlerReport = Object\.values\(filteredPersonnelCases\.reduce/);
});

test('personnel case Excel export is admin-only and respects report filters', () => {
  assert.match(app, /const exportPersonnelCaseReportExcel = \(\) => \{\s*if \(!isAdmin \|\| filteredPersonnelCases\.length === 0\) return/);
  assert.match(app, /filteredPersonnelCases\.map\(item => \{/);
  assert.match(app, /'خلاصه مسئولان'/);
  assert.match(app, /XLSX\.writeFile\(workbook, 'گزارش-پرونده‌های-اداری\.xlsx'\)/);
});

test('personnel case report exposes date and handler filters plus filtered Excel action', () => {
  assert.match(app, /type="date" value=\{personnelCaseFrom\}/);
  assert.match(app, /type="date" value=\{personnelCaseTo\}/);
  assert.match(app, /value=\{personnelCaseAssigneeFilter\}/);
  assert.match(app, /onClick=\{exportPersonnelCaseReportExcel\}/);
});

test('personnel case queue supports text search and status filtering', () => {
  assert.match(app, /\[personnelCaseSearch, setPersonnelCaseSearch\] = useState/);
  assert.match(app, /\[personnelCaseStatusFilter, setPersonnelCaseStatusFilter\] = useState/);
  assert.match(app, /const statusMatch = personnelCaseStatusFilter === 'all' \|\| item\.status === personnelCaseStatusFilter/);
  assert.match(app, /searchText\.includes\(personnelCaseSearch\.trim\(\)\.toLocaleLowerCase\('fa'\)\)/);
  assert.match(app, /aria-label="فیلتر وضعیت پرونده"/);
});


test('personnel case queue paginates beyond the initial 200 rows and loads matching audit events', async () => {
  const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');
  assert.match(app, /personnelCasesHasMore/);
  assert.match(app, /loadingMorePersonnelCases/);
  assert.match(app, /\.or\(`created_at\.lt\.\$\{cursor\.created_at\},and\(created_at\.eq\.\$\{cursor\.created_at\},id\.gt\.\$\{cursor\.id\}\)`\)/);
  assert.match(app, /setPersonnelCasesHasMore\(data\.length === 200\)/);
  assert.match(app, /\.in\('case_id', data\.map\(item => item\.id\)\)/);
  assert.match(app, /بارگذاری ۲۰۰ پرونده بعدی/);
  assert.match(app, /loadMorePersonnelCases/);
});


test('personnel case pagination uses deterministic ordering and always releases loading state', () => {
  assert.match(app, /const cursor = personnelCases\[personnelCases\.length - 1\]/);\n  assert.match(app, /\.order\('created_at', \{ ascending: false \}\)\.order\('id', \{ ascending: true \}\)\.limit\(200\)/);\n  assert.doesNotMatch(app, /const offset = personnelCases\.length/);
  assert.match(app, /finally \{\s*setLoadingMorePersonnelCases\(false\)\s*\}/);
  assert.match(app, /ارتباط برای بارگذاری پرونده‌های بیشتر برقرار نشد/);
});


test('personnel case queue filters by case type and clears the filter', () => {
  assert.match(app, /\[personnelCaseTypeFilter, setPersonnelCaseTypeFilter\] = useState\('all'\)/);
  assert.match(app, /personnelCaseTypeFilter === 'all' \|\| item\.case_type === personnelCaseTypeFilter/);
  assert.match(app, /aria-label="فیلتر نوع پرونده"/);
  assert.match(app, /setPersonnelCaseTypeFilter\('all'\)/);
});


test('personnel case pagination uses a stable keyset cursor instead of offset paging', () => {
  assert.match(app, /const cursor = personnelCases\[personnelCases\.length - 1\]/);
  assert.match(app, /created_at\.lt\.\$\{cursor\.created_at\}/);
  assert.match(app, /created_at\.eq\.\$\{cursor\.created_at\},id\.gt\.\$\{cursor\.id\}/);
  assert.match(app, /\.limit\(200\)/);
  assert.doesNotMatch(app, /\.range\(offset, offset \+ 199\)/);
});
