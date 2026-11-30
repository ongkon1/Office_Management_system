import type { TaskDeleted, TaskDeleteInput } from '@/contracts/task-deletion';
import { serverPost } from './http';

export function deleteTask(input: TaskDeleteInput) {
  return serverPost<TaskDeleted>('/api/time', { operation: 'task.delete', input });
}
