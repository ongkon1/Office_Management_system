import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { TeamMemberView, TeamTaskView } from '@/contracts/team-lead';
import { toDayStatusView, toDurationView } from '@/lib/status';

const listTasks = vi.hoisted(() => vi.fn());
const listMembers = vi.hoisted(() => vi.fn());
const listProjects = vi.hoisted(() => vi.fn());
const getProjectFormOptions = vi.hoisted(() => vi.fn());
const saveTask = vi.hoisted(() => vi.fn());

vi.mock('@/features/access/session-provider', () => ({
  useSession: () => ({
    user: {
      userId: 'usr-lead', employeeId: 'emp-lead', displayName: 'Team Lead', primaryRole: 'team_lead',
      departmentLeadScopes: [],
    },
  }),
}));
vi.mock('@/components/feedback/toast', () => ({ useToast: () => ({ show: vi.fn() }) }));
vi.mock('@/services/runtime/team-lead', () => ({ teamLeadService: { listTasks, listMembers, listProjects, getProjectFormOptions, saveTask } }));
vi.mock('@/features/tasks/task-category-field', () => ({ TaskCategoryField: ({ onChange }: { onChange: (id: string) => void }) => <button type="button" onClick={() => onChange('category')}>Choose category</button> }));
vi.mock('@/features/tasks/task-client-field', () => ({ TaskClientField: ({ onChange }: { onChange: (id: string) => void }) => <button type="button" onClick={() => onChange('client')}>Choose client</button> }));
vi.mock('./task-review-queue', () => ({ TaskReviewQueue: () => null }));
vi.mock('@/features/tasks/task-workflow', () => ({
  TaskWorkflowBoard: ({ tasks, scopeFilter }: { tasks: readonly { id: string; title: string }[]; scopeFilter?: React.ReactNode }) => (
    <>{scopeFilter}<ul aria-label="Visible tasks">{tasks.map((task) => <li key={task.id}>{task.title}</li>)}</ul></>
  ),
  TaskDetailTransitions: () => null,
  TaskHistoryTimeline: () => null,
}));

import { TeamTaskBoard } from './work-management';

function task(id: string, title: string, employeeId: string, employeeName: string): TeamTaskView {
  return {
    id, version: 1, title, projectId: 'prj-1', projectLabel: 'Project',
    division: { id: 'div-1', name: 'PowerInAI', code: 'PIA', isRestricted: false },
    assignee: { id: employeeId, fullName: employeeName, employeeCode: employeeId, avatarUrl: null, designation: null },
    supportingMembers: [], status: 'pending', priority: 'medium', startDateLabel: null, startDate: null,
    dueDate: null, dueDateLabel: null, estimated: toDurationView(60), actual: toDurationView(0),
    variance: { minutes: -60, label: '−1:00' }, isOverdue: false,
    review: { state: 'not_required', label: 'Assigned', detail: 'Assigned task.', blocksTimeEntry: false, reviewerName: null, reviewedAtLabel: null, note: null },
    description: null, checklist: [], workHistory: [],
  };
}

const teammate: TeamMemberView = {
  employee: { id: 'emp-member', fullName: 'Nadia Rahman', employeeCode: 'EMP-1001', avatarUrl: null, designation: null },
  divisions: [], departments: [], attendanceLabel: 'Office', active: toDurationView(0),
  status: toDayStatusView('missing'), openRemarkCount: 0,
};

describe('Team Lead task owner filter', () => {
  it('shows only the lead by default and supports selecting multiple team members', async () => {
    listTasks.mockResolvedValue({
      status: 'success',
      data: [
        task('task-own', 'Prepare my report', 'emp-lead', 'Team Lead'),
        task('task-member', 'Review customer notes', 'emp-member', 'Nadia Rahman'),
      ],
    });
    listMembers.mockResolvedValue({ status: 'success', data: [teammate] });
    const user = userEvent.setup();

    render(<TeamTaskBoard />);

    const selector = await screen.findByRole('button', { name: /Team member.*My tasks/i });
    expect(screen.getByText('Prepare my report')).toBeInTheDocument();
    expect(screen.queryByText('Review customer notes')).not.toBeInTheDocument();

    await user.click(selector);
    const mine = screen.getByRole('checkbox', { name: 'My tasks' });
    const teammateOption = screen.getByRole('checkbox', { name: 'Nadia Rahman' });
    expect(mine).toHaveAttribute('aria-checked', 'true');
    await user.click(teammateOption);
    expect(screen.getByText('Prepare my report')).toBeInTheDocument();
    expect(screen.getByText('Review customer notes')).toBeInTheDocument();

    await user.click(mine);
    expect(screen.queryByText('Prepare my report')).not.toBeInTheDocument();
    expect(screen.getByText('Review customer notes')).toBeInTheDocument();
  });
});

it('defaults the task assignee to the creator and saves a selected teammate instead', async () => {
  const user = userEvent.setup();
  listTasks.mockResolvedValue({ status: 'success', data: [] });
  listMembers.mockResolvedValue({ status: 'success', data: [teammate] });
  listProjects.mockResolvedValue({ status: 'success', data: [
    { id: 'prj-1', code: 'PRJ-1', name: 'CRM', division: { id: 'div-1' }, canManage: true, canAddTasks: true },
    { id: 'prj-2', code: 'PRJ-2', name: 'Website', division: { id: 'div-2' }, canManage: true, canAddTasks: true },
  ] });
  getProjectFormOptions.mockResolvedValue({ status: 'success', data: { people: [
    { value: 'emp-lead', label: 'Team Lead', divisionIds: ['div-1'] },
    { value: 'emp-member', label: 'Nadia Rahman', divisionIds: ['div-1', 'div-2'] },
  ] } });
  saveTask.mockResolvedValue({ status: 'success', data: task('created', 'New task', 'emp-member', 'Nadia Rahman') });
  render(<TeamTaskBoard />);

  await user.click(await screen.findByRole('button', { name: 'New task' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Create task' }));
  const assignee = dialog.getByLabelText(/Assignee/);
  expect(assignee).toHaveValue('emp-lead');
  expect(assignee).toBeDisabled();
  const chooseProject = async (term: string) => {
    const project = dialog.getByRole('combobox', { name: /^Project/ });
    fireEvent.mouseDown(project, { button: 0, which: 1 });
    fireEvent.input(await dialog.findByRole('searchbox'), { target: { value: term } });
    fireEvent.mouseUp(await dialog.findByRole('option', { name: new RegExp(term) }));
  };
  await waitFor(() => expect(dialog.getByRole('combobox', { name: /^Project/ })).toHaveClass('select2-selection'));
  await chooseProject('Website');
  await waitFor(() => expect(assignee).toHaveValue(''));
  await chooseProject('CRM');
  expect(assignee).toHaveValue('emp-lead');
  await user.selectOptions(assignee, 'emp-member');
  await user.type(dialog.getByLabelText(/Task title/), 'New task');
  await user.click(dialog.getByRole('button', { name: 'Choose category' }));
  await user.click(dialog.getByRole('button', { name: 'Choose client' }));
  await user.type(dialog.getByLabelText(/Estimate in minutes/), '90');
  await user.click(dialog.getByRole('button', { name: 'Create task' }));
  await waitFor(() => expect(saveTask).toHaveBeenCalledWith('usr-lead',
    expect.objectContaining({ projectId: 'prj-1', assigneeEmployeeId: 'emp-member' }), undefined));
});
