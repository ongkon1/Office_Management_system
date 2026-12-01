import type { Priority, TaskReviewState, TaskStatus } from './domain';

export interface TaskEditInput {
  readonly taskId: string;
  readonly expectedVersion: number;
  readonly idempotencyKey: string;
  readonly title: string;
  readonly description: string | null;
  readonly priority: Priority;
  readonly dueDate: string | null;
  readonly estimatedMinutes: number;
}

export interface TaskEdited {
  readonly taskId: string;
  readonly version: number;
}

export function isEmployeeEditableTaskStage(status: TaskStatus, review: TaskReviewState): boolean {
  return status === 'pending' && review !== 'rejected';
}
