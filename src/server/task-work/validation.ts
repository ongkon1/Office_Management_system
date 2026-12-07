import { z } from 'zod';
import { dateSchema, entryInputSchema } from '@/server/time/validation';
const id = z.string().min(1).max(36);
const status = z.enum(['pending', 'in_progress', 'completed']);
export const transitionInputSchema = z.object({
    taskId: id, fromStatus: status, toStatus: status,
    // Accepted for contract compatibility, never used as authority.
    actorRole: z.enum(['employee', 'team_lead', 'super_admin', 'hr_manager', 'management']),
    note: z.string().trim().max(10000).nullable(),
    idempotencyKey: z.string().trim().min(1).max(128), expectedVersion: z.number().int().positive(),
    directWork: entryInputSchema.pick({ workLocation: true, overtimeReason: true, criticalExplanation: true }).optional(),
}).strict();
export const assignmentInputSchema = z.object({ taskId: id, assigneeEmployeeId: id, expectedVersion: z.number().int().positive(), idempotencyKey: z.string().trim().min(1).max(128) }).strict();
export const taskDeleteInputSchema = assignmentInputSchema.omit({ assigneeEmployeeId: true });
export const taskEditInputSchema = taskDeleteInputSchema.extend({
    title: z.string().trim().min(1, 'Enter a task title.').max(240),
    description: z.string().trim().max(10000).nullable(),
    priority: z.enum(['low', 'medium', 'high', 'urgent']),
    dueDate: dateSchema.nullable(),
    estimatedMinutes: z.number().int().min(0).max(10_000_000),
}).strict();
