'use client';

import { useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Alert } from '@/components/feedback/alert';
import { Dialog } from '@/components/feedback/overlay';
import { useToast } from '@/components/feedback/toast';
import { Button } from '@/components/ui/button';
import { deleteTask } from '@/services/server/task-deletion';

export function TaskDeleteButton({ task, onDeleted }: {
  task: { id: string; version: number; title: string };
  onDeleted: () => void;
}) {
  const toast = useToast();
  const [key, setKey] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);

  async function confirm() {
    if (!key || busy.current) return;
    busy.current = true;
    setSaving(true);
    setError('');
    const result = await deleteTask({ taskId: task.id, expectedVersion: task.version, idempotencyKey: key });
    busy.current = false;
    setSaving(false);
    if (result.status !== 'success') {
      setError(result.message);
      return;
    }
    setKey(null);
    toast.show({ tone: 'success', title: 'Task deleted', description: task.title });
    onDeleted();
  }

  return (
    <>
      <Button variant="ghost" size="sm" className="text-danger" iconLeading={<Trash2 aria-hidden className="size-4" />}
        aria-label={`Delete ${task.title}`} onClick={() => { setError(''); setKey(crypto.randomUUID()); }}>
        Delete
      </Button>
      <Dialog open={key !== null} onClose={() => { if (!busy.current) setKey(null); }} title="Delete task?"
        description={task.title}>
        <div className="space-y-4">
          <p>The task will be removed from the board. Any time already logged will stay in the timesheet.</p>
          {error && <Alert tone="danger" title="Could not delete task" live>{error}</Alert>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" disabled={saving} onClick={() => setKey(null)}>Cancel</Button>
            <Button variant="danger" loading={saving} onClick={confirm}>Delete task</Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
