import type { TaskReportQuery, TaskReportView } from '@/contracts/task-report';
import { serverGet } from './http';

export function taskReport(query: TaskReportQuery) {
  return serverGet<TaskReportView>('/api/reporting', { view: 'task-report', ...query });
}
