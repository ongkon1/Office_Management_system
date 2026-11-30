import type { TaskReviewState, TaskStatus } from './domain';

export interface TaskDeleteInput {
  readonly taskId: string;
  readonly expectedVersion: number;
  readonly idempotencyKey: string;
}

export interface TaskDeleted {
  readonly taskId: string;
}

export function isDeletableTaskStage(status: TaskStatus, review: TaskReviewState): boolean {
  return (status === 'pending' || status === 'in_progress') && review !== 'rejected';
}
