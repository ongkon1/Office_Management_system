import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { toDurationView } from '@/lib/status';
import type { TaskReviewRowView } from '@/contracts/task-review';
import { TaskReviewQueue } from './task-review-queue';

const { queue, decide, show } = vi.hoisted(() => ({
  queue: vi.fn(), decide: vi.fn(), show: vi.fn(),
}));
vi.mock('@/features/access/session-provider', () => ({
  useSession: () => ({ user: { userId: 'lead', primaryRole: 'team_lead' } }),
}));
vi.mock('@/components/feedback/toast', () => ({ useToast: () => ({ show }) }));
vi.mock('@/services/runtime/task-review', () => ({ taskReviewService: { queue, decide } }));

it('approves the review queue in one action and refreshes after a partial success', async () => {
  const rows: TaskReviewRowView[] = ['first', 'second'].map(id => ({
    id, title: id, projectLabel: 'Project', divisionCode: 'PIA', requestedByName: 'Employee',
    priority: 'medium', dueDateLabel: null, estimated: toDurationView(30), description: null,
    requestedAtLabel: 'Today', href: `/tasks/${id}`,
  }));
  queue.mockResolvedValueOnce({ status: 'success', data: { rows } })
    .mockResolvedValue({ status: 'success', data: { rows: [rows[1]] } });
  decide.mockResolvedValueOnce({ status: 'success' }).mockResolvedValueOnce({ status: 'conflict' });
  const onDecided = vi.fn();
  const user = userEvent.setup();
  render(<TaskReviewQueue onDecided={onDecided} />);

  await user.click(await screen.findByRole('button', { name: 'Approve all' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Approve all tasks?' }));
  expect(dialog.getByText(/Approve 2 tasks awaiting your review/)).toBeInTheDocument();
  expect(decide).not.toHaveBeenCalled();
  await user.click(dialog.getByRole('button', { name: 'Approve all' }));

  await waitFor(() => expect(show).toHaveBeenCalledWith(expect.objectContaining({
    tone: 'warning', title: '1 of 2 tasks approved',
  })));
  const approval = { decision: 'approved', note: '' };
  expect(decide.mock.calls).toEqual([['lead', 'first', approval], ['lead', 'second', approval]]);
  expect(onDecided).toHaveBeenCalledOnce();
  expect(queue).toHaveBeenCalledTimes(2);
  expect(await screen.findByRole('link', { name: 'second' })).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'first' })).not.toBeInTheDocument();
});
