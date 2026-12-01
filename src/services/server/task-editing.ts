import type { TaskEdited, TaskEditInput } from '@/contracts/task-editing';
import { serverPost } from './http';

export function editTask(input: TaskEditInput) {
  return serverPost<TaskEdited>('/api/time', { operation: 'task.edit', input });
}
