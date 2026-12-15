import ExcelJS from 'exceljs';
import { expect, it } from 'vitest';
import type { TaskReportRow, TaskReportView } from '@/contracts/task-report';
import { taskReportCostLabel, taskReportWorkbook } from './task-report-excel';

const duration = (minutes: number) => ({ minutes, display: '', accessibleLabel: '' }) as TaskReportRow['spent'];
const project = { id: 'p-1', name: 'Portal' };

function row(id: string, title: string, minutes: number, cost: TaskReportRow['cost']): TaskReportRow {
  return { id, title, assignee: { id: 'e-1', name: 'Nadia Rahman' }, client: null, project, spent: duration(minutes), cost };
}

const report: TaskReportView = {
  range: { from: '2026-09-01', to: '2026-09-30' },
  assignees: [{ id: 'e-1', name: 'Nadia Rahman' }],
  clients: [],
  projects: [project],
  rows: [
    row('t-1', 'Design review', 419, {
      visible: true, value: { amount: '1234.50', currency: 'BDT' }, display: 'BDT 1,234.50', compact: 'BDT 1.2K',
    }),
    row('t-2', '=HYPERLINK("http://x")', 60, { visible: false, reason: 'permission_required' }),
    row('t-3', 'Testing', 1500, { visible: false, reason: 'unverified' }),
    row('t-4', 'Deploy', 30, { visible: false, reason: 'not_recorded' }),
  ],
  totals: { spent: duration(2009), cost: { visible: false, reason: 'permission_required' }, excludesUnratedWork: false },
  pageInfo: { page: 1, pageSize: 4, totalItems: 4, totalPages: 1, hasPreviousPage: false, hasNextPage: false },
};

/** ExcelJS reads a `[h]:mm` cell back as a date counted from Excel's 1899-12-30 epoch. */
const minutesIn = (value: unknown) => Math.round(((value as Date).getTime() - Date.UTC(1899, 11, 30)) / 60_000);

async function load(bytes: Uint8Array) {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(bytes.buffer as ArrayBuffer);
  return book;
}

it('labels hidden cost exactly as the screen does and never as blank or zero', () => {
  expect(report.rows.map(r => taskReportCostLabel(r.cost)))
    .toEqual(['BDT 1,234.50', 'Restricted', 'Pending verification', 'BDT rate not configured']);
});

it('writes every row with exact minutes, guarded text and the applied filters', async () => {
  const book = await load(await taskReportWorkbook(report, { assigneeId: 'e-1', title: 'review' }, '2026-09-30T10:00:00Z'));
  const sheet = book.getWorksheet('Task Report')!;
  expect(sheet.getRow(4).values).toEqual([undefined, 'Task title', 'Assigned person', 'Client', 'Project', 'Hours spent', 'Cost']);
  expect(sheet.rowCount).toBe(4 + report.rows.length + 1);

  const first = sheet.getRow(5);
  expect(first.getCell(1).value).toBe('Design review');
  expect(first.getCell(3).value).toBe('No client');
  // 6:59 stays 6:59: the value is the exact minute count as a fraction of a day.
  expect(minutesIn(first.getCell(5).value)).toBe(419);
  expect(first.getCell(5).numFmt).toBe('[h]:mm');
  expect(first.getCell(6).value).toBe('BDT 1,234.50');

  // A formula-looking title is stored as text, never as a formula.
  expect(sheet.getRow(6).getCell(1).value).toBe('\'=HYPERLINK("http://x")');
  expect(sheet.getRow(6).getCell(6).value).toBe('Restricted');
  expect(minutesIn(sheet.getRow(7).getCell(5).value)).toBe(1500);

  // Totals row last: exact summed minutes, and a hidden cost total stays labelled.
  const total = sheet.getRow(4 + report.rows.length + 1);
  expect(total.getCell(1).value).toBe('Total');
  expect(minutesIn(total.getCell(5).value)).toBe(2009);
  expect(total.getCell(5).numFmt).toBe('[h]:mm');
  expect(total.getCell(6).value).toBe('Restricted');

  const filters = book.getWorksheet('Filters')!;
  const selections = Object.fromEntries(
    filters.getRows(2, filters.rowCount - 1)!.map(r => [r.getCell(1).value, r.getCell(2).value]),
  );
  expect(selections['Assigned person']).toBe('Nadia Rahman');
  expect(selections['Task title']).toBe('review');
  expect(selections['Client']).toBe('All clients');
  expect(selections['Tasks']).toBe('4');
});

it('writes a visible cost total as the exact server display string', async () => {
  const visible: TaskReportView = {
    ...report,
    rows: [report.rows[0]],
    totals: { spent: duration(419), cost: { visible: true, value: { amount: '1234.50', currency: 'BDT' }, display: 'BDT 1,234.50', compact: 'BDT 1.2K' }, excludesUnratedWork: false },
  };
  const sheet = (await load(await taskReportWorkbook(visible, {}, '2026-09-30T10:00:00Z'))).getWorksheet('Task Report')!;
  const total = sheet.getRow(6);
  expect(total.getCell(1).value).toBe('Total');
  expect(minutesIn(total.getCell(5).value)).toBe(419);
  expect(total.getCell(6).value).toBe('BDT 1,234.50');
});

it('notes under the cost total when work without a BDT rate was counted as zero', async () => {
  const unrated: TaskReportView = {
    ...report,
    rows: [report.rows[3]],
    totals: { spent: duration(30), cost: { visible: true, value: { amount: '0.00', currency: 'BDT' }, display: 'BDT 0.00', compact: 'BDT 0' }, excludesUnratedWork: true },
  };
  const sheet = (await load(await taskReportWorkbook(unrated, {}, '2026-09-30T10:00:00Z'))).getWorksheet('Task Report')!;
  expect(sheet.getRow(6).getCell(6).value).toBe('BDT 0.00');
  expect(sheet.getRow(7).getCell(6).value).toBe('Work without a BDT rate counted as 0');
});
