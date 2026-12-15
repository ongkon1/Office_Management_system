import ExcelJS from 'exceljs';
import type { TeamSummaryMetrics, TeamSummaryReport } from '@/contracts/team-summary-report';
import { businessToday } from '@/lib/business-date';
import { formatDateRange, formatTimestamp } from '@/lib/format';
import { describeTeamSummaryDay } from '@/lib/team-summary-day';

const excelTime = (minutes: number) => minutes / 1440;

function employeeSheetName(name: string, used: Set<string>) {
  const cleaned = [...name.normalize()].filter(char => char.charCodeAt(0) >= 32 && !'[]:*?/\\'.includes(char))
    .join('').trim().replace(/^'+|'+$/g, '').trim() || 'Employee';
  const trimName = (limit: number) => cleaned.slice(0, limit).replace(/[\uD800-\uDBFF]$/u, '').replace(/'+$/, '').trimEnd();
  let candidate = trimName(31);
  for (let number = 2; used.has(candidate.toLowerCase()); number++) {
    const suffix = ` (${number})`;
    candidate = trimName(31 - suffix.length) + suffix;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

export async function teamSummaryWorkbook(report: TeamSummaryReport) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('Team Summary', { views: [{ state: 'frozen', ySplit: 4 }] });
  sheet.columns = [30, 16, 14, 14, 14, 16, 16, 16].map(width => ({ width }));
  const band = (row: ExcelJS.Row, width = 8) => {
    for (let column = 1; column <= width; column++) {
      const cell = row.getCell(column);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D496E' } };
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    }
  };
  sheet.mergeCells('A1:H1');
  sheet.getCell('A1').value = 'Team Summary';
  band(sheet.getRow(1));
  sheet.mergeCells('A2:H2');
  sheet.getCell('A2').value = `${formatDateRange(report.range.from, report.range.to)} · Asia/Dhaka`;
  sheet.mergeCells('A3:H3');
  sheet.getCell('A3').value = `Generated ${formatTimestamp(report.generatedAt)}`;
  band(sheet.addRow(['Employee', 'Active time', 'Logged tasks', 'Completed', 'Done %', 'Billable time', 'Under-time', 'Overtime']));
  const add = (name: string, metrics: TeamSummaryMetrics) => {
    // Excel stores time as a fraction of a day. Bracketed hours show durations over 24 hours.
    const row = sheet.addRow([name, excelTime(metrics.activeMinutes), metrics.tasks, metrics.completed,
      metrics.tasks ? metrics.completed / metrics.tasks : null, excelTime(metrics.billableMinutes),
      excelTime(metrics.underTimeMinutes), excelTime(metrics.overtimeMinutes)]);
    for (const column of [2, 6, 7, 8]) row.getCell(column).numFmt = '[h]:mm';
    row.getCell(5).numFmt = '0%';
    return row;
  };
  for (const row of report.rows) add(row.employee, row);
  band(add('Total', report.totals));
  const usedNames = new Set(['team summary', 'filters', 'history']);
  const today = businessToday(new Date(report.generatedAt));
  for (const employee of report.rows) {
    const daily = book.addWorksheet(employeeSheetName(employee.employee, usedNames), { views: [{ state: 'frozen', ySplit: 3 }] });
    daily.columns = [25, 16, 14, 14, 16, 16, 34].map(width => ({ width }));
    daily.mergeCells('A1:G1');
    daily.getCell('A1').value = employee.employee;
    band(daily.getRow(1), 7);
    daily.mergeCells('A2:G2');
    daily.getCell('A2').value = `${formatDateRange(report.range.from, report.range.to)} · Asia/Dhaka`;
    band(daily.addRow(['Date', 'Active work', 'Break', 'Total', 'Under-time', 'Overtime', 'Status']), 7);
    for (const day of employee.days) {
      const row = daily.addRow([new Date(`${day.date}T00:00:00Z`), excelTime(day.activeMinutes), excelTime(day.breakMinutes),
        excelTime(day.totalMinutes), excelTime(day.underTimeMinutes), excelTime(day.overtimeMinutes),
        describeTeamSummaryDay(day, today).label]);
      row.getCell(1).numFmt = 'ddd, d mmm yyyy';
      for (const column of [2, 3, 4, 5, 6]) row.getCell(column).numFmt = '[h]:mm';
    }
  }
  const filters = book.addWorksheet('Filters');
  filters.columns = [{ width: 28 }, { width: 85 }];
  filters.addRow(['Filter', 'Selection']).font = { bold: true };
  filters.addRow(['Date range', formatDateRange(report.range.from, report.range.to)]);
  for (const item of report.filters) filters.addRow([item.label, item.values.join(', ')]);
  filters.addRow(['Time calculations', 'Active and billable time use matching work logs. Under-time and overtime use the full day for each matching employee-date.']);
  filters.addRow(['Task counts', 'Distinct tasks with matching work per employee. Completed reflects current task status.']);
  filters.getColumn(2).alignment = { wrapText: true };
  return new Uint8Array(await book.xlsx.writeBuffer());
}
