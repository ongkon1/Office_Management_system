import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('@/lib/business-date', () => ({ businessToday: () => '2026-09-02' }));
const deleteTask = vi.hoisted(() => vi.fn().mockResolvedValue({ status: 'success', data: { taskId: 'tsk-1' } }));
vi.mock('@/services/server/task-deletion', () => ({ deleteTask }));
const { editTask, getById } = vi.hoisted(() => ({ editTask: vi.fn(), getById: vi.fn() }));
vi.mock('@/services/server/task-editing', () => ({ editTask }));
vi.mock('@/services/runtime/employee', () => ({ employeeTaskService: { getById } }));

import { ToastProvider } from '@/components/feedback/toast';
import type { RoleKey } from '@/contracts/domain';
import { toDurationView } from '@/lib/status';
import { mockStore } from '@/services/mock/store';
import {
  mockTimesheetService,
  resetTaskWorkflowState,
} from '@/services/mock/timesheet';
import {
  TaskWorkflowBoard,
  type WorkflowBoardTask,
} from './task-workflow';

function boardTask(
  overrides: Partial<WorkflowBoardTask> = {},
): WorkflowBoardTask {
  return {
    id: 'tsk-1',
    version: 1,
    title: 'Model evaluation harness',
    href: '/tasks/tsk-1',
    project: { name: 'Vision Platform v2', code: 'PIA-VP2' },
    division: { name: 'PowerInAI', code: 'PIA' },
    assignee: { id: 'emp-1001', fullName: 'Nadia Rahman' },
    status: 'in_progress',
    reviewState: 'approved',
    estimated: toDurationView(2400),
    actual: toDurationView(120),
    variance: { minutes: -2280, label: '−38:00' },
    dueDate: '2026-09-10',
    dueDateLabel: '10 Sep 2026',
    isOverdue: false,
    reviewBlockedReason: null,
    canLogWorkWhenInProgress: true,
    ...overrides,
  };
}

function renderBoard(
  task: WorkflowBoardTask | WorkflowBoardTask[],
  onMoved = vi.fn(),
  viewerEmployeeId: string | null = null,
  actorRole: RoleKey = 'employee',
  showDueDateRange = false,
) {
  return {
    onMoved,
    ...render(
      <ToastProvider>
        <TaskWorkflowBoard
          tasks={Array.isArray(task) ? task : [task]}
          actorRole={actorRole}
          viewerUserId="usr-test"
          viewerEmployeeId={viewerEmployeeId}
          showDueDateRange={showDueDateRange}
          onMoved={onMoved}
        />
      </ToastProvider>,
    ),
  };
}

async function settleStoreRefresh() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 260));
  });
}

async function submitTransition(button: HTMLElement) {
  await act(async () => {
    fireEvent.click(button);
    await new Promise((resolve) => setTimeout(resolve, 520));
  });
}

beforeEach(() => {
  mockStore.reset();
  resetTaskWorkflowState();
});

describe('task workflow board', () => {
  it('applies and clears an inclusive due date range in My Tasks', async () => {
    renderBoard([
      boardTask({ id: 'first-day', title: 'First boundary', dueDate: '2026-09-02' }),
      boardTask({ id: 'last-day', title: 'Last boundary', dueDate: '2026-09-10' }),
      boardTask({ id: 'outside', title: 'Outside range', dueDate: '2026-09-11' }),
      boardTask({ id: 'no-date', title: 'No due date', dueDate: null }),
    ], vi.fn(), null, 'employee', true);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Due date range/ }));
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-09-02' } });
    expect(screen.getByRole('button', { name: 'Apply dates' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-09-10' } });
    await user.click(screen.getByRole('button', { name: 'Apply dates' }));
    const board = within(screen.getByLabelText('Task status board'));
    expect(board.getByRole('link', { name: 'First boundary' })).toBeInTheDocument();
    expect(board.getByRole('link', { name: 'Last boundary' })).toBeInTheDocument();
    expect(board.queryByRole('link', { name: 'Outside range' })).toBeNull();
    expect(board.queryByRole('link', { name: 'No due date' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(board.getByRole('link', { name: 'Outside range' })).toBeInTheDocument();
    expect(board.getByRole('link', { name: 'No due date' })).toBeInTheDocument();
  });

  it('filters all three workflow statuses for Super Admin across layouts', async () => {
    const tasks = [
      boardTask({ id: 'pending', title: 'Pending example', status: 'pending' }),
      boardTask({ id: 'in-progress', title: 'In progress example', status: 'in_progress', canLogWorkWhenInProgress: false }),
      boardTask({ id: 'completed', title: 'Completed example', status: 'completed' }),
    ];
    renderBoard(tasks, vi.fn(), null, 'super_admin');
    const user = userEvent.setup();
    const filter = screen.getByRole('combobox', { name: 'Filter tasks by status' });
    expect(filter).toHaveValue('all');
    await user.selectOptions(filter, 'pending');
    expect(screen.getAllByRole('link', { name: 'Pending example' }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('link', { name: 'Completed example' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Grid view' }));
    const grid = within(screen.getByRole('region', { name: 'Task grid' }));
    expect(grid.getAllByRole('link').map(link => link.textContent)).toEqual(['Pending example']);
    await user.selectOptions(filter, 'in_progress');
    expect(grid.getAllByRole('link').map(link => link.textContent)).toEqual(['In progress example']);
    await user.selectOptions(filter, 'completed');
    expect(grid.getAllByRole('link').map(link => link.textContent)).toEqual(['Completed example']);
    await user.click(screen.getByRole('button', { name: 'List view' }));
    const list = within(screen.getByRole('region', { name: 'Task list' }));
    expect(list.getAllByRole('link').map(link => link.textContent)).toEqual(['Completed example']);
    expect(list.getByRole('button', { name: 'Reopen' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(filter).toHaveValue('all');
    expect(list.getAllByRole('link')).toHaveLength(3);
  });

  it('lets a Super Administrator toggle the card grid while keeping search filters', async () => {
    const task = boardTask();
    renderBoard(task, vi.fn(), null, 'super_admin');
    const user = userEvent.setup();
    const toggle = screen.getByRole('button', { name: 'Grid view' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await user.type(screen.getByRole('searchbox', { name: 'Search tasks' }), 'model');
    toggle.focus();
    await user.keyboard('{Enter}');
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    const grid = within(screen.getByRole('region', { name: 'Task grid' }));
    expect(grid.getByRole('link', { name: task.title })).toBeInTheDocument();
    expect(grid.getByRole('article')).toHaveAttribute('draggable', 'false');
    await user.click(screen.getByRole('button', { name: 'Board view' }));
    expect(screen.queryByRole('region', { name: 'Task grid' })).toBeNull();
    expect(screen.getByRole('searchbox', { name: 'Search tasks' })).toHaveValue('model');
  });

  it.each(['employee', 'team_lead', 'hr_manager'] as const)('lets %s switch among all task layouts', async role => {
    const task = boardTask();
    renderBoard(task, vi.fn(), null, role);
    const user = userEvent.setup();
    const board = screen.getByRole('button', { name: 'Board view' });
    expect(board).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('combobox', { name: 'Filter tasks by status' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Grid view' }));
    expect(within(screen.getByRole('region', { name: 'Task grid' })).getByRole('link', { name: task.title })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'List view' }));
    expect(within(screen.getByRole('region', { name: 'Task list' })).getByRole('link', { name: task.title })).toBeInTheDocument();
    await user.click(board);
    expect(board).toHaveAttribute('aria-pressed', 'true');
    expect(within(screen.getByLabelText('Task status board')).getByRole('link', { name: task.title })).toBeInTheDocument();
  });

  it('edits an assigned Pending task beside Delete and refreshes after saving', async () => {
    const task = boardTask({ status: 'pending', canDelete: true, canEdit: true });
    getById.mockResolvedValue({ status: 'success', data: {
      summary: { ...task, priority: 'medium', review: { state: 'approved' } },
      description: 'Original task description',
    } });
    editTask.mockResolvedValue({ status: 'success', data: { taskId: task.id, version: 2 } });
    const { onMoved } = renderBoard(task, vi.fn(), task.assignee!.id);
    const user = userEvent.setup();
    const edit = screen.getAllByRole('button', { name: 'Edit Model evaluation harness' })[0];
    expect(edit.nextElementSibling).toHaveAccessibleName('Delete Model evaluation harness');
    await user.click(edit);
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit task' }));
    const title = await dialog.findByRole('textbox', { name: /Task title/ });
    expect(title).toHaveValue(task.title);
    await user.clear(title);
    await user.type(title, 'Updated model harness');
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(onMoved).toHaveBeenCalledOnce());
    expect(editTask).toHaveBeenCalledWith({
      taskId: task.id, expectedVersion: task.version, idempotencyKey: expect.any(String),
      title: 'Updated model harness', description: 'Original task description',
      priority: 'medium', dueDate: task.dueDate, estimatedMinutes: task.estimated.minutes,
    });
  });

  it('hides Edit after starting a task', () => {
    renderBoard(boardTask({ status: 'in_progress', canDelete: true, canEdit: true }));
    expect(screen.queryByRole('button', { name: 'Edit Model evaluation harness' })).toBeNull();
  });

  it.each(['pending', 'in_progress'] as const)('confirms deletion from %s and refreshes the board', async status => {
    deleteTask.mockClear();
    const { onMoved } = renderBoard(boardTask({ status, canDelete: true }));
    const user = userEvent.setup();
    await user.click(screen.getAllByRole('button', { name: 'Delete Model evaluation harness' })[0]);
    const dialog = screen.getByRole('dialog', { name: 'Delete task?' });
    expect(deleteTask).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Delete task' }));
    await waitFor(() => expect(onMoved).toHaveBeenCalledOnce());
    expect(deleteTask).toHaveBeenCalledWith({ taskId: 'tsk-1', expectedVersion: 1, idempotencyKey: expect.any(String) });
  });

  it('does not offer deletion on completed tasks', () => {
    renderBoard(boardTask({ status: 'completed', canDelete: true }));
    expect(screen.queryByRole('button', { name: 'Delete Model evaluation harness' })).toBeNull();
  });

  it('starts a task with an optional note and offers work logging separately', async () => {
    const user = userEvent.setup();
    renderBoard(boardTask({
      id: 'tsk-9',
      title: 'Data retention review',
      href: '/tasks/tsk-9',
      status: 'pending',
      actual: toDurationView(0),
    }));
    await screen.findAllByText('Latest note:');

    const desktopBoard = screen.getByLabelText('Task status board');
    await user.click(within(desktopBoard).getByRole('button', { name: 'Start' }));
    const dialog = await screen.findByRole('dialog', { name: 'Start task' });
    expect(within(dialog).getByLabelText('Note (optional)')).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText('Note (optional)'), 'Reviewed the source material.');
    await submitTransition(within(dialog).getByRole('button', { name: 'Start' }));

    expect(await within(dialog).findByText(/created no active time/i)).toBeInTheDocument();
    expect(await within(dialog).findByRole('link', { name: "Log today's work" })).toHaveAttribute(
      'href',
      '/timesheets/2026-09-02?task=tsk-9',
    );
    await settleStoreRefresh();
  });

  it('opens Complete from the keyboard and keeps final work separate', async () => {
    const user = userEvent.setup();
    renderBoard(boardTask());
    await screen.findAllByText('Latest note:');
    const before = await mockTimesheetService.getDay({
      employeeId: 'emp-1001',
      date: '2026-09-02',
    });

    const desktopBoard = screen.getByLabelText('Task status board');
    const complete = within(desktopBoard).getByRole('button', { name: 'Complete' });
    complete.focus();
    await user.keyboard('{Enter}');

    const dialog = await screen.findByRole('dialog', { name: 'Complete task' });
    expect(within(dialog).getByLabelText('Note (optional)')).toBeInTheDocument();
    expect(await within(dialog).findByRole('link', { name: 'Log final work first' })).toHaveAttribute(
      'href',
      '/timesheets/2026-09-02?task=tsk-1',
    );
    await submitTransition(within(dialog).getByRole('button', { name: 'Complete' }));
    await screen.findByText('This transition created no active time. It is recorded separately in task history.');

    const after = await mockTimesheetService.getDay({
      employeeId: 'emp-1001',
      date: '2026-09-02',
    });
    expect(before.status).toBe('success');
    expect(after.status).toBe('success');
    if (before.status === 'success' && after.status === 'success') {
      expect(after.data.summary.active.minutes).toBe(before.data.summary.active.minutes);
      expect(after.data.summary.break.minutes).toBe(before.data.summary.break.minutes);
      expect(after.data.summary.total.minutes).toBe(before.data.summary.total.minutes);
    }
    await settleStoreRefresh();
  });

  it('requires a reason before reopening and preserves completion history', async () => {
    const user = userEvent.setup();
    renderBoard(
      boardTask({
        id: 'tsk-8',
        title: 'Benchmark report write-up',
        href: '/tasks/tsk-8',
        status: 'completed',
        canLogWorkWhenInProgress: true,
      }),
    );
    await screen.findAllByText('Latest note:');

    const desktopBoard = screen.getByLabelText('Task status board');
    await user.click(within(desktopBoard).getByRole('button', { name: 'Reopen' }));
    const dialog = await screen.findByRole('dialog', { name: 'Reopen task' });
    await submitTransition(within(dialog).getByRole('button', { name: 'Reopen' }));
    expect(await within(dialog).findByText('Enter a reason for reopening this task.')).toBeInTheDocument();
    await user.type(within(dialog).getByRole('textbox'), 'More evidence is needed.');
    await submitTransition(within(dialog).getByRole('button', { name: 'Reopen' }));
    await screen.findByText('This transition created no active time. It is recorded separately in task history.');

    const history = await mockTimesheetService.getTaskHistory('tsk-8');
    expect(history.status).toBe('success');
    if (history.status !== 'success') return;
    const transitions = history.data.items.filter((item) => item.kind === 'transition');
    expect(transitions.map((item) => item.transition.toStatus)).toEqual([
      'completed',
      'in_progress',
    ]);
    await settleStoreRefresh();
  });

  it('renders a desktop board and a status-grouped mobile list from the same scoped tasks', async () => {
    const { container } = renderBoard(boardTask());
    await screen.findAllByText('Latest note:');
    expect(container.querySelector('[data-board-layout="desktop"]')).toHaveClass('md:grid');
    expect(container.querySelector('[data-board-layout="mobile"]')).toHaveClass('md:hidden');
    expect(screen.getAllByText('Model evaluation harness')).toHaveLength(2);
  });

  it('opens the same confirmation panel when a card is dragged to an allowed column', async () => {
    const { container } = renderBoard(boardTask());
    await screen.findAllByText('Latest note:');
    const card = container.querySelector<HTMLElement>('[data-board-layout="desktop"] [data-task-id="tsk-1"]');
    const completedColumn = container.querySelector<HTMLElement>('[data-status-column="completed"]');
    if (!card || !completedColumn) throw new Error('Expected task card and Completed column.');
    const dataTransfer = {
      effectAllowed: 'none',
      setData: vi.fn(),
    };

    fireEvent.dragStart(card, { dataTransfer });
    fireEvent.dragOver(completedColumn, { dataTransfer });
    fireEvent.drop(completedColumn, { dataTransfer });

    expect(await screen.findByRole('dialog', { name: 'Complete task' })).toBeInTheDocument();
  });

  it('shows scoped counts only for the tasks supplied by the authorized service', async () => {
    renderBoard(boardTask());
    await screen.findAllByText('Latest note:');
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /Workflow board/ })).toHaveTextContent('1');
      expect(screen.getByRole('tab', { name: 'Rejected' })).not.toHaveTextContent(/\d/);
      const board = screen.getByLabelText('Task status board');
      expect(within(board).getAllByLabelText('0 tasks')).toHaveLength(2);
      expect(within(board).getByLabelText('1 tasks')).toBeInTheDocument();
    });
  });

  it('keeps rejected work out of Pending and exposes reopen only to Team Leads', async () => {
    const rejected = boardTask({
      status: 'pending',
      reviewState: 'rejected',
      reviewBlockedReason: 'Your Team Lead did not approve this task.',
    });
    const employeeUser = userEvent.setup();
    const employeeView = renderBoard(rejected);
    expect(screen.getByRole('tab', { name: /Rejected/ })).toHaveTextContent('1');
    expect(screen.queryByLabelText('Task status board')).toBeInTheDocument();
    await employeeUser.click(screen.getByRole('tab', { name: /Rejected/ }));
    await screen.findAllByText('Latest note:');
    const rejectedCard = screen.getByRole('article');
    expect(within(rejectedCard).getByText('Rejected')).toBeInTheDocument();
    expect(within(rejectedCard).queryByText('Pending')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reopen review' })).not.toBeInTheDocument();
    employeeView.unmount();

    const user = userEvent.setup();
    renderBoard(rejected, vi.fn(), null, 'team_lead');
    await user.click(screen.getByRole('tab', { name: /Rejected/ }));
    await user.click(await screen.findByRole('button', { name: 'Reopen review' }));
    const dialog = await screen.findByRole('dialog', { name: 'Reopen task review' });
    await user.click(within(dialog).getByRole('button', { name: 'Reopen review' }));
    expect(await within(dialog).findByText('Enter a reason for reopening review.')).toBeInTheDocument();
  });

  it('prevents an owned task completion when today is in a verified period', async () => {
    const period = mockStore.findPeriod('per-2026-09');
    if (!period) throw new Error('September demo period is missing.');
    mockStore.updatePeriod(period.id, {
      ...period,
      status: 'verified',
      verifiedAt: '2026-09-15T09:00:00+06:00',
      verifiedBy: { userId: 'usr-3001', displayName: 'Rezaul Haque' },
    });

    const user = userEvent.setup();
    renderBoard(boardTask({
      project: { id: 'prj-vp2', name: 'Vision Platform v2', code: 'PIA-VP2' },
      division: { id: 'pia', name: 'PowerInAI', code: 'PIA' },
    }), vi.fn(), 'emp-1001');
    await screen.findAllByText('Latest note:');
    const desktopBoard = screen.getByLabelText('Task status board');
    await user.click(within(desktopBoard).getByRole('button', { name: 'Complete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Complete task' });

    expect(await within(dialog).findByText(/request a verified-period amendment/i)).toBeInTheDocument();
    expect(within(dialog).queryByRole('link', { name: 'Log final work first' })).not.toBeInTheDocument();
    await submitTransition(within(dialog).getByRole('button', { name: 'Complete' }));
    expect(await within(dialog).findByText(/selected work date is in a verified period/i)).toBeInTheDocument();
    expect(within(dialog).queryByText(/task status updated/i)).not.toBeInTheDocument();
    await settleStoreRefresh();
  });

  it('surfaces a stale-board conflict and offers a reload action', async () => {
    const user = userEvent.setup();
    renderBoard(boardTask());
    await screen.findAllByText('Latest note:');
    let moved: Awaited<ReturnType<typeof mockTimesheetService.transitionTask>> | undefined;
    await act(async () => {
      moved = await mockTimesheetService.transitionTask({
        taskId: 'tsk-1',
        expectedVersion: 1,
        fromStatus: 'in_progress',
        toStatus: 'completed',
        actorRole: 'employee',
        note: null,
        idempotencyKey: 'external-move',
      });
      await new Promise((resolve) => setTimeout(resolve, 260));
    });
    expect(moved?.status).toBe('success');

    const desktopBoard = screen.getByLabelText('Task status board');
    await user.click(within(desktopBoard).getByRole('button', { name: 'Complete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Complete task' });
    await submitTransition(within(dialog).getByRole('button', { name: 'Complete' }));

    expect(await within(dialog).findByText('The board is out of date')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Reload board' })).toBeInTheDocument();
    await settleStoreRefresh();
  });
});

describe('completing a task can log its final work', () => {
  const owned = () => boardTask({
    estimated: toDurationView(90),
    project: { id: 'prj-vp2', name: 'Vision Platform v2', code: 'PIA-VP2' },
    division: { id: 'pia', name: 'PowerInAI', code: 'PIA' },
  });
  const activeToday = async (date = '2026-09-02') => {
    const day = await mockTimesheetService.getDay({ employeeId: 'emp-1001', date });
    if (day.status !== 'success') throw new Error('day');
    return day.data.summary.active.minutes;
  };
  async function openComplete() {
    const user = userEvent.setup();
    renderBoard(owned(), vi.fn(), 'emp-1001');
    await screen.findAllByText('Latest note:');
    await user.click(within(screen.getByLabelText('Task status board')).getByRole('button', { name: 'Complete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Complete task' });
    return { user, dialog, field: await within(dialog).findByLabelText(/Time spent/) };
  }

  it('uses the read-only estimate when directly completing an owned Pending task', async () => {
    const task = mockStore.findTask('tsk-1')!;
    mockStore.updateTask(task.id, { ...task, status: 'pending', estimatedMinutes: 90 });
    const before = await activeToday();
    renderBoard({ ...owned(), status: 'pending' }, vi.fn(), 'emp-1001', 'team_lead');
    const user = userEvent.setup();
    const board = within(screen.getByLabelText('Task status board'));
    await user.click(board.getByRole('button', { name: 'Complete directly' }));
    const dialog = await screen.findByRole('dialog');
    const field = await within(dialog).findByLabelText(/Time spent/);
    expect(field).toHaveValue('1:30');
    expect(field).toHaveAttribute('readonly');
    await user.type(within(dialog).getByLabelText(/^Reason/), 'Finished before the board was updated.');
    await submitTransition(within(dialog).getByRole('button', { name: 'Complete directly' }));
    await screen.findByText('1:30 was saved on the 2 Sep 2026 timesheet.');
    expect(mockStore.findTask(task.id)?.status).toBe('completed');
    expect(await activeToday()).toBe(before + 90);
  });

  it('prefills the estimate and saves it as a work log if left unchanged', async () => {
    const before = await activeToday();
    const { user, dialog, field } = await openComplete();
    expect(field).toHaveValue('1:30');
    expect(await activeToday()).toBe(before);
    await user.type(within(dialog).getByLabelText(/What you finished/), 'Benchmark results written up');
    await submitTransition(within(dialog).getByRole('button', { name: 'Complete' }));
    await screen.findByText('1:30 was saved on the 2 Sep 2026 timesheet.');
    expect(await activeToday()).toBe(before + 90);
    const history = await mockTimesheetService.getTaskHistory('tsk-1');
    if (history.status !== 'success') throw new Error('history');
    expect(history.data.items.filter((item) => item.kind === 'transition').map((item) => item.transition.toStatus)).toContain('completed');
    expect(history.data.items).toContainEqual(expect.objectContaining({
      kind: 'work_log', workLog: expect.objectContaining({ completedWork: 'Benchmark results written up' }),
    }));
    await settleStoreRefresh();
  });

  it('logs on a selected past work date without adding time to today', async () => {
    const past = '2026-08-30';
    const beforePast = await activeToday(past);
    const beforeToday = await activeToday();
    const { user, dialog } = await openComplete();
    const date = within(dialog).getByLabelText(/Work date/);
    expect(date).toHaveValue('2026-09-02');
    expect(date).toHaveAttribute('max', '2026-09-02');
    fireEvent.change(date, { target: { value: '2026-09-03' } });
    expect(within(dialog).getByRole('button', { name: 'Complete' })).toBeDisabled();
    fireEvent.change(date, { target: { value: past } });
    const field = await within(dialog).findByLabelText(/Time spent/);
    expect(field).toHaveValue('1:30');
    await user.clear(field);
    await user.type(field, '0:30');
    await user.tab();
    await submitTransition(within(dialog).getByRole('button', { name: 'Complete' }));
    await screen.findByText('0:30 was saved on the 30 Aug 2026 timesheet.');
    expect(await activeToday(past)).toBe(beforePast + 30);
    expect(await activeToday()).toBe(beforeToday);
    await settleStoreRefresh();
  });

  it('requires actual time before completing an owned task', async () => {
    const before = await activeToday();
    const { user, dialog, field } = await openComplete();
    await user.clear(field);
    await user.tab();
    await submitTransition(within(dialog).getByRole('button', { name: 'Complete' }));
    expect(await within(dialog).findByText('Actual time is required to complete your task.')).toBeInTheDocument();
    expect(within(dialog).queryByText(/task status updated/i)).not.toBeInTheDocument();
    expect(await activeToday()).toBe(before);
    await settleStoreRefresh();
  });

  it('saves the time and completes the task with a blank outcome', async () => {
    const before = await activeToday();
    const { user, dialog, field } = await openComplete();
    await user.clear(field);
    await user.type(field, '0:45');
    await user.tab();
    await submitTransition(within(dialog).getByRole('button', { name: 'Complete' }));
    await screen.findByText('0:45 was saved on the 2 Sep 2026 timesheet.');
    expect(await activeToday()).toBe(before + 45);
    const history = await mockTimesheetService.getTaskHistory('tsk-1');
    if (history.status !== 'success') throw new Error('history');
    expect(history.data.items).toContainEqual(expect.objectContaining({
      kind: 'work_log', workLog: expect.objectContaining({ completedWork: 'Final work on Model evaluation harness' }),
    }));
    await settleStoreRefresh();
  });
});
