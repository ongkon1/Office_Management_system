'use client';

import { useRef, useState, type FormEvent, type RefObject } from 'react';
import { Pencil } from 'lucide-react';
import type { Priority } from '@/contracts/domain';
import type { EmployeeTaskDetailView } from '@/contracts/employee-views';
import { isEmployeeEditableTaskStage } from '@/contracts/task-editing';
import { Alert } from '@/components/feedback/alert';
import { Dialog } from '@/components/feedback/overlay';
import { useToast } from '@/components/feedback/toast';
import { Field, FormErrorSummary } from '@/components/forms/field';
import { Input, Select, Textarea } from '@/components/forms/inputs';
import { Button } from '@/components/ui/button';
import { useAsync } from '@/lib/use-async';
import { employeeTaskService } from '@/services/runtime/employee';
import { editTask } from '@/services/server/task-editing';

const priorities = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
] as const;

export function TaskEditButton({ task, employeeId, onEdited }: {
  task: { id: string; title: string };
  employeeId: string;
  onEdited: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" size="sm" aria-label={`Edit ${task.title}`}
        iconLeading={<Pencil aria-hidden className="size-4" />} onClick={() => setOpen(true)}>
        Edit
      </Button>
      {open && <TaskEditDialog task={task} employeeId={employeeId}
        onClose={() => setOpen(false)} onEdited={onEdited} />}
    </>
  );
}

function TaskEditDialog({ task, employeeId, onClose, onEdited }: {
  task: { id: string; title: string };
  employeeId: string;
  onClose: () => void;
  onEdited: () => void;
}) {
  const { state, reload } = useAsync(() => employeeTaskService.getById(task.id, employeeId), [task.id, employeeId]);
  const busyRef = useRef(false);
  const detail = state.status === 'success' ? state.data : null;
  const canEdit = detail && detail.summary.assignee?.id === employeeId &&
    isEmployeeEditableTaskStage(detail.summary.status, detail.summary.review.state);
  const close = () => { if (!busyRef.current) onClose(); };

  return (
    <Dialog open onClose={close} dismissOnBackdrop={false} title="Edit task" description={task.title}>
      {state.status === 'loading' && <p role="status">Loading task details…</p>}
      {state.status === 'failure' && (
        <Alert tone="danger" title="Could not load task details">
          <Button variant="secondary" size="sm" onClick={reload}>Try again</Button>
        </Alert>
      )}
      {detail && (canEdit ? (
        <TaskEditForm detail={detail} busyRef={busyRef} onClose={close}
          onEdited={() => { onClose(); onEdited(); }} />
      ) : <Alert tone="warning" title="This task is no longer editable" />)}
    </Dialog>
  );
}

function TaskEditForm({ detail, busyRef, onClose, onEdited }: {
  detail: EmployeeTaskDetailView;
  busyRef: RefObject<boolean>;
  onClose: () => void;
  onEdited: () => void;
}) {
  const { summary } = detail;
  const toast = useToast();
  const [form, setForm] = useState({
    title: summary.title, description: detail.description ?? '', priority: summary.priority,
    dueDate: summary.dueDate ?? '', estimatedMinutes: String(summary.estimated.minutes),
  });
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<readonly { field: string; message: string }[]>([]);
  const [failure, setFailure] = useState('');
  const requestKey = useRef<string | null>(null);

  function change<K extends keyof typeof form>(field: K, value: (typeof form)[K]) {
    requestKey.current = null;
    setForm(current => ({ ...current, [field]: value }));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyRef.current) return;
    if (!/^\d+$/.test(form.estimatedMinutes)) {
      setErrors([{ field: 'estimatedMinutes', message: 'Enter a whole number of minutes.' }]);
      return;
    }
    busyRef.current = true;
    setSaving(true);
    setErrors([]);
    setFailure('');
    requestKey.current ??= crypto.randomUUID();
    const result = await editTask({
      ...form, taskId: summary.id, expectedVersion: summary.version, idempotencyKey: requestKey.current,
      description: form.description || null, dueDate: form.dueDate || null, estimatedMinutes: Number(form.estimatedMinutes),
    });
    busyRef.current = false;
    setSaving(false);
    if (result.status === 'success') {
      toast.show({ tone: 'success', title: 'Task updated', description: form.title.trim() });
      onEdited();
    } else if (result.status === 'validation_failure') {
      setErrors(result.fieldErrors.map(error => ({ field: error.field.replace(/^input\./, ''), message: error.message })));
    } else {
      setFailure(result.message);
    }
  }

  const errorFor = (field: string) => errors.find(error => error.field === field)?.message;
  return (
    <form onSubmit={save} className="space-y-4">
      <FormErrorSummary errors={errors} title="Could not save task" />
      {failure && <Alert tone="danger" title="Could not save task" live>{failure}</Alert>}
      <fieldset disabled={saving} className="space-y-4">
        <Field label="Task title" required error={errorFor('title')}>
          <Input value={form.title} maxLength={240} onChange={event => change('title', event.target.value)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Priority" error={errorFor('priority')}>
            <Select options={priorities} value={form.priority} onChange={event => change('priority', event.target.value as Priority)} />
          </Field>
          <Field label="Due date" error={errorFor('dueDate')}>
            <Input type="date" value={form.dueDate} onChange={event => change('dueDate', event.target.value)} />
          </Field>
          <Field label="Estimate in minutes" required error={errorFor('estimatedMinutes')}>
            <Input type="number" min={0} max={10000000} step={1} value={form.estimatedMinutes}
              onChange={event => change('estimatedMinutes', event.target.value)} />
          </Field>
        </div>
        <Field label="Description" error={errorFor('description')}>
          <Textarea rows={3} maxLength={10000} value={form.description}
            onChange={event => change('description', event.target.value)} />
        </Field>
      </fieldset>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" disabled={saving} onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" loading={saving}>Save changes</Button>
      </div>
    </form>
  );
}
