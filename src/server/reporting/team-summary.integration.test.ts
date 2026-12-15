import { randomUUID } from 'node:crypto';
import ExcelJS from 'exceljs';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { HrRepository } from '@/server/hr/repository';
import { RequestApplication } from '@/server/hr/requests';
import { CRM, CRM_TASK, EMPLOYEE, POWERINAI, data, phase7Database } from '@/server/test/phase7-fixture';
import { ReportApplication } from './application';
import { getTeamSummary, listTeamSummaryOptions } from './team-summary';
import { teamSummaryWorkbook } from './team-summary-excel';

let env: Awaited<ReturnType<typeof phase7Database>>;
beforeAll(async () => { env = await phase7Database(); });
afterAll(async () => { await env?.close(); });

async function application(user: number) {
  const actor = await env.actor(user);
  return new ReportApplication(new RequestApplication(new HrRepository(env.pool), async () => actor, () => '2026-09-03T06:00:00.000Z'));
}

it('combines all work filters and exports the same rows and daily exception totals', async () => {
  const client = randomUUID();
  await env.pool.execute('INSERT INTO clients(id,name) VALUES(?,?)', [client, 'Summary test client']);
  await env.pool.execute("UPDATE tasks SET client_id=?,billing_type='billable',status='completed',completed_at='2026-09-02 12:00:00' WHERE id=?", [client, CRM_TASK]);
  const app = await application(1);
  const query = {
    range: { from: '2026-09-01', to: '2026-09-03' },
    filters: { client: [client], project: [CRM], division: [POWERINAI], employee: [EMPLOYEE(3)] },
    overtimeOnly: false,
  };
  const report = data(await getTeamSummary(app, query));
  expect(report.rows).toHaveLength(1);
  expect(report.totals).toMatchObject({
    activeMinutes: 180, billableMinutes: 180, tasks: 1, completed: 1, underTimeMinutes: 0, overtimeMinutes: 0,
  });
  expect(report.rows[0].days).toMatchObject([
    { date: '2026-09-02', activeMinutes: 180, breakMinutes: 60, totalMinutes: 240, status: 'complete' },
  ]);
  const employeePeriod = data(await getTeamSummary(app, { ...query, filters: { employee: [EMPLOYEE(3)] } }));
  expect(employeePeriod.rows[0].days.map(day => day.date)).toEqual(['2026-09-01', '2026-09-02', '2026-09-03']);

  await env.pool.execute("UPDATE time_entries SET active_minutes=60 WHERE id='a0000000-0000-4000-8000-000000000001'");
  expect(data(await getTeamSummary(app, query)).totals).toMatchObject({
    activeMinutes: 60, underTimeMinutes: 120, overtimeMinutes: 0,
  });
  await env.pool.execute("UPDATE time_entries SET active_minutes=360 WHERE id='a0000000-0000-4000-8000-000000000001'");
  const overtime = data(await getTeamSummary(app, query));
  expect(overtime.totals).toMatchObject({ activeMinutes: 360, underTimeMinutes: 0, overtimeMinutes: 180 });
  expect(data(await getTeamSummary(app, { ...query, filters: { ...query.filters, client: [randomUUID()] } })).rows).toHaveLength(0);

  const book = new ExcelJS.Workbook();
  await book.xlsx.load((await teamSummaryWorkbook(overtime)).buffer);
  const summary = book.getWorksheet('Team Summary')!;
  expect(summary.getCell('A6').text).toBe('Total');
  // ExcelJS reads numeric duration cells back as dates relative to Excel's epoch.
  expect(summary.getCell('B6').value).toEqual(new Date(Date.UTC(1899, 11, 30, 6)));
  expect(summary.getCell('H6').value).toEqual(new Date(Date.UTC(1899, 11, 30, 3)));
  expect(summary.getCell('H6').numFmt).toBe('[h]:mm');
  expect(book.getWorksheet('Filters')?.getSheetValues().flat()).toContain('Summary test client');
  const daily = book.getWorksheet(overtime.rows[0].employee)!;
  expect(book.worksheets.map(sheet => sheet.name)).toEqual(['Team Summary', overtime.rows[0].employee, 'Filters']);
  expect(daily.getCell('A4').value).toEqual(new Date('2026-09-02T00:00:00Z'));
  expect(daily.getCell('B4').value).toEqual(summary.getCell('B6').value);
  expect(daily.getCell('F4').value).toEqual(summary.getCell('H6').value);
  expect(daily.getCell('G4').text).toBe('Overtime');

  const repeatedName = 'Team Summary';
  const repeatedBook = new ExcelJS.Workbook();
  await repeatedBook.xlsx.load((await teamSummaryWorkbook({
    ...overtime, rows: [{ ...overtime.rows[0], employee: repeatedName },
      { ...overtime.rows[0], employeeId: 'another', employee: `${repeatedName}[]` }],
  })).buffer);
  expect(repeatedBook.worksheets.map(sheet => sheet.name)).toEqual(['Team Summary', 'Team Summary (2)', 'Team Summary (3)', 'Filters']);
});

it('rejects report and filter requests from outside the Super Administrator role', async () => {
  const hr = await application(4);
  expect(await listTeamSummaryOptions(hr)).toMatchObject({ status: 'permission_denied' });
  expect(await getTeamSummary(hr, {})).toMatchObject({ status: 'permission_denied' });
});
