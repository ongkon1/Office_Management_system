import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import TaskCategoriesPage from './page';

vi.mock('@/features/access/session-provider', () => ({
  useSession: () => ({ user: { userId: 'admin', roles: ['super_admin'] } }),
}));
vi.mock('@/services/server/task-categories', () => ({
  taskCategories: () => Promise.resolve({ status: 'success', data: [
    { id: 'a', name: 'Analysis', isActive: true },
    { id: 'b', name: 'Build', isActive: true },
    { id: 'c', name: 'Consulting', isActive: false },
  ] }),
}));

it('sorts categories by name and combines status and search filters', async () => {
  const user = userEvent.setup();
  render(<TaskCategoriesPage />);
  await screen.findByText('Analysis');
  const categories = () => screen.getAllByRole('button', { name: /^Edit / }).map(button => button.getAttribute('aria-label'));
  expect(categories()).toEqual(['Edit Analysis', 'Edit Build', 'Edit Consulting']);
  await user.selectOptions(screen.getByLabelText('Sort by name'), 'desc');
  expect(categories()).toEqual(['Edit Consulting', 'Edit Build', 'Edit Analysis']);
  await user.selectOptions(screen.getByLabelText('Status'), 'archived');
  expect(categories()).toEqual(['Edit Consulting']);
  await user.type(screen.getByLabelText('Search categories'), 'build');
  expect(screen.getByText('No categories match these filters.')).toBeInTheDocument();
  await user.selectOptions(screen.getByLabelText('Status'), 'active');
  expect(categories()).toEqual(['Edit Build']);
});
