import type { TaskReportQuery, TaskReportView } from '@/contracts/task-report';
import { serverGet } from './http';

export function taskReport(query: TaskReportQuery) {
  return serverGet<TaskReportView>('/api/reporting', { view: 'task-report', ...query });
}

/** Every task matching the applied filters, as an Excel workbook. */
export async function downloadTaskReport(query: TaskReportQuery) {
  const filters: Record<string, string> = {};
  for (const key of ['title', 'assigneeId', 'projectId', 'clientId', 'from', 'to'] as const) {
    const value = query[key];
    if (value) filters[key] = value;
  }
  const response = await fetch('/api/reporting', {
    method: 'POST', credentials: 'same-origin', cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ operation: 'task-report.export', query: filters }),
  });
  if (!response.ok || !response.headers.get('Content-Type')?.includes('spreadsheetml')) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.message ?? 'Excel export could not be generated. Try again.');
  }
  return response.blob();
}
