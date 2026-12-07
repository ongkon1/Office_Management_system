'use client';

import * as React from 'react';
import Link from 'next/link';
import { Check, CheckCheck, X } from 'lucide-react';
import type { TaskReviewRowView } from '@/contracts/task-review';
import { taskReviewService as mockTaskReviewService } from '@/services/runtime/task-review';
import { useAsync } from '@/lib/use-async';
import { useSession } from '@/features/access/session-provider';
import { useToast } from '@/components/feedback/toast';
import { Card, CardHeader } from '@/components/feedback/card';
import { Alert, Callout } from '@/components/feedback/alert';
import { Dialog } from '@/components/feedback/overlay';
import { Field } from '@/components/forms/field';
import { Textarea } from '@/components/forms/inputs';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Duration } from '@/components/ui/misc';

/**
 * `FE-0782` — the Team Lead's task review queue.
 *
 * Shown on the team task board rather than as a separate destination: a Team
 * Lead reviewing what their team proposed is doing the same job as looking at
 * the board, and a second route would make the queue easy to never visit.
 *
 * The panel disappears entirely when nothing is waiting. An empty queue with a
 * heading is a permanent reminder of nothing.
 */
export function TaskReviewQueue({ onDecided }: { onDecided?: () => void }) {
  const { user } = useSession();
  const toast = useToast();
  const [target, setTarget] = React.useState<{
    row: TaskReviewRowView;
    decision: 'approved' | 'rejected';
  } | null>(null);
  const [note, setNote] = React.useState('');
  const [noteError, setNoteError] = React.useState<string | null>(null);
  const [conflict, setConflict] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [bulkIds, setBulkIds] = React.useState<readonly string[] | null>(null);
  const decidingRef = React.useRef(false);

  const { state, reload } = useAsync(
    () => mockTaskReviewService.queue(user?.userId ?? ''),
    [user?.userId],
  );

  if (state.status !== 'success' || state.data.rows.length === 0) return null;

  const rows = state.data.rows;

  async function decide() {
    if (!target || decidingRef.current) return;
    decidingRef.current = true;
    setNoteError(null);
    setConflict(null);
    setBusy(true);

    const result = await mockTaskReviewService.decide(user?.userId ?? '', target.row.id, {
      decision: target.decision,
      note,
    });
    decidingRef.current = false;
    setBusy(false);

    if (result.status === 'success') {
      const approved = target.decision === 'approved';
      setTarget(null);
      setNote('');
      reload();
      onDecided?.();
      toast.show({
        tone: approved ? 'success' : 'info',
        title: approved ? 'Task approved' : 'Task not approved',
        description: approved
          ? `${target.row.requestedByName} can now record time against it.`
          : `${target.row.requestedByName} will see your note.`,
      });
      return;
    }

    if (result.status === 'validation_failure') {
      setNoteError(
        result.fieldErrors.map((error) => `${error.message} ${error.guidance}`).join(' '),
      );
      return;
    }

    setTarget(null);
    setConflict(
      'guidance' in result ? `${result.message} ${result.guidance ?? ''}`.trim() : result.message,
    );
    reload();
  }

  async function approveAll() {
    if (!bulkIds?.length || user?.primaryRole !== 'team_lead' || decidingRef.current) return;
    decidingRef.current = true;
    setBusy(true);
    setConflict(null);

    let approved = 0;
    for (const id of bulkIds) {
      // Use each task's normal review so the server rechecks the current lead
      // and records the existing audit and notification for each decision.
      const result = await mockTaskReviewService.decide(user.userId, id, { decision: 'approved', note: '' });
      if (result.status === 'success') approved += 1;
    }

    const remaining = bulkIds.length - approved;
    decidingRef.current = false;
    setBusy(false);
    setBulkIds(null);
    reload();
    if (approved > 0) onDecided?.();
    toast.show({
      tone: remaining ? 'warning' : 'success',
      title: `${approved} of ${bulkIds.length} tasks approved`,
      description: remaining ? 'Check the refreshed queue for tasks that still need review.' : undefined,
    });
  }

  return (
    <Card className="mt-5">
      <CardHeader
        title={`${rows.length} task${rows.length === 1 ? '' : 's'} raised by your team`}
        description="Approve a task before the person who raised it can record time against it."
        actions={user?.primaryRole === 'team_lead' && (
          <Button variant="secondary" disabled={busy}
            iconLeading={<CheckCheck aria-hidden className="size-4" />}
            onClick={() => setBulkIds(rows.map(row => row.id))}>
            Approve all
          </Button>
        )}
      />

      {conflict && (
        <Alert tone="warning" className="mt-4" title="This could not be recorded" live>
          {conflict}
        </Alert>
      )}

      <ul aria-label="Tasks awaiting your review" className="mt-4 flex flex-col gap-3">
        {rows.map((row) => (
          <li key={row.id} className="rounded-md border border-border p-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                {/*
                  `inline-flex min-h-6` gives the link a 24px effective target
                  (WCAG 2.5.8). A bare inline link inherits the line box and
                  came out 18px tall — the same pattern every other list in the
                  product already uses.
                */}
                <Link
                  href={row.href}
                  className="inline-flex min-h-6 items-center text-body-sm font-medium text-ink hover:text-accent"
                >
                  {row.title}
                </Link>
                <p className="mt-0.5 text-caption text-ink-muted">
                  {row.requestedByName} · {row.projectLabel}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="neutral">{row.divisionCode}</Badge>
                <Badge tone={row.priority === 'urgent' ? 'danger' : 'neutral'}>
                  {row.priority}
                </Badge>
              </div>
            </div>

            {row.description && (
              <p className="mt-2 text-caption text-ink-muted">{row.description}</p>
            )}

            <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-caption text-ink-muted">
              <div>
                <dt className="inline">Estimate </dt>
                <dd className="inline tabular text-ink">
                  <Duration value={row.estimated} />
                </dd>
              </div>
              {row.dueDateLabel && (
                <div>
                  <dt className="inline">Due </dt>
                  <dd className="inline text-ink">{row.dueDateLabel}</dd>
                </div>
              )}
              <div>
                <dt className="inline">Raised </dt>
                <dd className="inline text-ink">{row.requestedAtLabel}</dd>
              </div>
            </dl>

            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="primary"
                disabled={busy}
                iconLeading={<Check aria-hidden className="size-4" />}
                onClick={() => setTarget({ row, decision: 'approved' })}
              >
                Approve
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                iconLeading={<X aria-hidden className="size-4" />}
                onClick={() => setTarget({ row, decision: 'rejected' })}
              >
                Do not approve
              </Button>
            </div>
          </li>
        ))}
      </ul>

      <Dialog
        open={bulkIds !== null}
        onClose={() => { if (!decidingRef.current) setBulkIds(null); }}
        dismissOnBackdrop={!busy}
        title="Approve all tasks?"
        description={`Approve ${bulkIds?.length ?? 0} ${bulkIds?.length === 1 ? 'task' : 'tasks'} awaiting your review. Each approval lets the assignee start recording work once the task is In Progress.`}
        footer={
          <>
            <Button variant="secondary" disabled={busy} onClick={() => setBulkIds(null)}>Cancel</Button>
            <Button variant="primary" onClick={approveAll} loading={busy}>Approve all</Button>
          </>
        }
      />

      <Dialog
        open={target !== null}
        onClose={() => {
          if (decidingRef.current) return;
          setTarget(null);
          setNoteError(null);
        }}
        title={target?.decision === 'approved' ? 'Approve this task' : 'Do not approve'}
        description={
          target?.decision === 'approved'
            ? `${target.row.requestedByName} will be able to record time against it.`
            : `${target?.row.requestedByName ?? 'The person who raised it'} will see your note and the task will not receive time.`
        }
        footer={
          <>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => {
                setTarget(null);
                setNoteError(null);
              }}
            >
              Cancel
            </Button>
            <Button variant="primary" onClick={decide} loading={busy}>
              {target?.decision === 'approved' ? 'Approve' : 'Do not approve'}
            </Button>
          </>
        }
      >
        {target?.decision === 'rejected' && (
          <Callout tone="info" className="mb-4">
            Say what would need to change. A refusal with no reason leaves the person no
            way to act on it.
          </Callout>
        )}
        <Field
          label={target?.decision === 'rejected' ? 'Note' : 'Note (optional)'}
          required={target?.decision === 'rejected'}
          error={noteError ?? undefined}
        >
          <Textarea
            name="note"
            rows={3}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>
      </Dialog>
    </Card>
  );
}
