import type { FieldError } from '@/contracts/results';

export function validateTaskCreation(input: {
  categoryId?: string | null;
  clientId?: string | null;
  startDate?: string | null;
  estimatedMinutes: number | string;
}): readonly FieldError[] {
  const errors: FieldError[] = [];
  function add(field: string, message: string, guidance: string) {
    errors.push({ field, code: 'INVALID_INPUT', message, guidance });
  }

  if (!input.categoryId)
    add('categoryId', 'Task category is required.', 'Choose an active task category.');
  if (!input.clientId)
    add('clientId', 'Client is required.', 'Choose an active client.');

  const start = typeof input.startDate === 'string' ? input.startDate : '';
  const instant = new Date(`${start}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !Number.isFinite(instant.getTime()) || instant.toISOString().slice(0, 10) !== start)
    add('startDate', 'Enter a valid start date.', 'Choose the first day of the task.');

  const estimate = typeof input.estimatedMinutes === 'number' || typeof input.estimatedMinutes === 'string'
    ? String(input.estimatedMinutes).trim() : '';
  const minutes = Number(estimate);
  if (!/^\d+$/.test(estimate) || !Number.isSafeInteger(minutes) || minutes <= 0 || minutes > 10_000_000)
    add('estimatedMinutes', 'Estimate must be a positive whole number of minutes.', 'Use 1 to 10,000,000 minutes, for example 90.');

  return errors;
}
