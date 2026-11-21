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
