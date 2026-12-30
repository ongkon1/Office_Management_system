import { render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { PageTitleScope } from './browser-tab-title';
import { PageHeader } from './page';

it('updates the browser tab from the current screen heading and breadcrumb', () => {
  document.title = 'Timesheet';
  const { rerender, unmount } = render(
    <PageTitleScope>
      <PageHeader title="Clients" />
    </PageTitleScope>,
  );
  expect(document.title).toBe('Clients · Timesheet');

  rerender(
    <PageTitleScope>
      <PageHeader title="Task Report" crumbs={[{ label: 'Reports', href: '/reports' }, { label: 'Task Report' }]} />
    </PageTitleScope>,
  );
  expect(document.title).toBe('Task Report · Reports · Timesheet');

  unmount();
  expect(document.title).toBe('Timesheet');
});

it('respects existing metadata outside authenticated screens', () => {
  document.title = 'Component showcase · Timesheet';
  const { unmount } = render(<PageHeader title="Sample heading" />);
  expect(document.title).toBe('Component showcase · Timesheet');
  unmount();
  document.title = '';
});
