import ExcelJS from 'exceljs';
import type { TeamSummaryMetrics, TeamSummaryReport } from '@/contracts/team-summary-report';
import { formatDateRange, formatTimestamp } from '@/lib/format';

export async function teamSummaryWorkbook(report: TeamSummaryReport) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('Team Summary', { views: [{ state: 'frozen', ySplit: 4 }] });
  sheet.columns = [30, 16, 14, 14, 14, 16, 16, 16].map(width => ({ width }));
  const band = (row: ExcelJS.Row, colour: string) => {
    for (let column = 1; column <= 8; column++) {
      const cell = row.getCell(column);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: colour } };
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    }
  };
  sheet.mergeCells('A1:H1');
  sheet.getCell('A1').value = 'Team Summary';
  band(sheet.getRow(1), 'FF1D496E');
  sheet.mergeCells('A2:H2');
  sheet.getCell('A2').value = `${formatDateRange(report.range.from, report.range.to)} · Asia/Dhaka`;
  sheet.mergeCells('A3:H3');
  sheet.getCell('A3').value = `Generated ${formatTimestamp(report.generatedAt)}`;
  band(sheet.addRow(['Employee', 'Active time', 'Logged tasks', 'Completed', 'Done %', 'Billable time', 'Under-time', 'Overtime']), 'FF1D496E');
  const add = (name: string, metrics: TeamSummaryMetrics) => {
    // Excel stores time as a fraction of a day. Bracketed hours show durations over 24 hours.
    const row = sheet.addRow([name, metrics.activeMinutes / 1440, metrics.tasks, metrics.completed,
      metrics.tasks ? metrics.completed / metrics.tasks : null, metrics.billableMinutes / 1440,
      metrics.underTimeMinutes / 1440, metrics.overtimeMinutes / 1440]);
    for (const column of [2, 6, 7, 8]) row.getCell(column).numFmt = '[h]:mm';
    row.getCell(5).numFmt = '0%';
    return row;
  };
  for (const row of report.rows) add(row.employee, row);
  band(add('Total', report.totals), 'FF1D496E');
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
