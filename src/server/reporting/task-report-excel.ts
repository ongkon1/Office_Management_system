import ExcelJS from 'exceljs';
import type { TaskReportOption, TaskReportRow, TaskReportView } from '@/contracts/task-report';
import { formatDateRange, formatTimestamp } from '@/lib/format';
import { safeSpreadsheetCell } from './formats';

/** Excel stores time as a fraction of a day; `[h]:mm` keeps whole minutes exact. */
const excelTime = (minutes: number) => minutes / 1440;

/**
 * The same words the screen shows (`TaskCost` and `MoneyValue`). A hidden cost
 * is never written as blank or zero, and the money stays the exact display
 * string, so the workbook never re-derives or re-rounds a figure.
 */
export function taskReportCostLabel(cost: TaskReportRow['cost']): string {
  if (cost.visible) return cost.display;
  if (cost.reason === 'unverified') return 'Pending verification';
  if (cost.reason === 'not_recorded') return 'BDT rate not configured';
  return 'Restricted';
}

export interface TaskReportExportFilters {
  readonly title?: string;
  readonly assigneeId?: string;
  readonly projectId?: string;
  readonly clientId?: string;
}

function chosen(items: readonly TaskReportOption[], id: string | undefined, all: string) {
  if (!id) return all;
  return items.find(item => item.id === id)?.name ?? 'Selection outside this range';
}

export async function taskReportWorkbook(
  report: TaskReportView,
  filters: TaskReportExportFilters,
  generatedAt: string,
) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('Task Report', { views: [{ state: 'frozen', ySplit: 4 }] });
  sheet.columns = [44, 26, 26, 30, 14, 26].map(width => ({ width }));
  const band = (row: ExcelJS.Row) => {
    for (let column = 1; column <= 6; column++) {
      const cell = row.getCell(column);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D496E' } };
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    }
  };
  sheet.mergeCells('A1:F1');
  sheet.getCell('A1').value = 'Task Report';
  band(sheet.getRow(1));
  sheet.mergeCells('A2:F2');
  sheet.getCell('A2').value = `${formatDateRange(report.range.from, report.range.to)} · Asia/Dhaka`;
  sheet.mergeCells('A3:F3');
  sheet.getCell('A3').value = `Generated ${formatTimestamp(generatedAt)}`;
  band(sheet.addRow(['Task title', 'Assigned person', 'Client', 'Project', 'Hours spent', 'Cost']));

  for (const row of report.rows) {
    const line = sheet.addRow([
      safeSpreadsheetCell(row.title),
      safeSpreadsheetCell(row.assignee?.name ?? 'Unavailable'),
      safeSpreadsheetCell(row.client?.name ?? 'No client'),
      safeSpreadsheetCell(row.project.name),
      excelTime(row.spent.minutes),
      taskReportCostLabel(row.cost),
    ]);
    line.getCell(5).numFmt = '[h]:mm';
    line.getCell(6).alignment = { horizontal: 'right' };
  }

  // The server's own totals: hours summed in minutes, cost rounded once over
  // every task, and hidden whenever any task's cost is hidden.
  const total = sheet.addRow(['Total', '', '', '', excelTime(report.totals.spent.minutes), taskReportCostLabel(report.totals.cost)]);
  total.font = { bold: true };
  total.getCell(5).numFmt = '[h]:mm';
  total.getCell(6).alignment = { horizontal: 'right' };
  for (let column = 1; column <= 6; column++) {
    total.getCell(column).border = { top: { style: 'thin' } };
  }
  if (report.totals.excludesUnratedWork) {
    sheet.addRow(['', '', '', '', '', 'Work without a BDT rate counted as 0']).getCell(6).alignment = { horizontal: 'right' };
  }

  const sheetFilters = book.addWorksheet('Filters');
  sheetFilters.columns = [{ width: 28 }, { width: 85 }];
  sheetFilters.addRow(['Filter', 'Selection']).font = { bold: true };
  sheetFilters.addRow(['Date range', formatDateRange(report.range.from, report.range.to)]);
  sheetFilters.addRow(['Task title', filters.title ? safeSpreadsheetCell(filters.title) : 'Any title']);
  sheetFilters.addRow(['Assigned person', safeSpreadsheetCell(chosen(report.assignees, filters.assigneeId, 'All people'))]);
  sheetFilters.addRow(['Client', safeSpreadsheetCell(chosen(report.clients, filters.clientId, 'All clients'))]);
  sheetFilters.addRow(['Project', safeSpreadsheetCell(chosen(report.projects, filters.projectId, 'All projects'))]);
  sheetFilters.addRow(['Tasks', String(report.rows.length)]);
  sheetFilters.addRow(['Hours spent', 'Active work recorded on each task inside the date range. Breaks are not included.']);
  sheetFilters.getColumn(2).alignment = { wrapText: true };
  return new Uint8Array(await book.xlsx.writeBuffer());
}
