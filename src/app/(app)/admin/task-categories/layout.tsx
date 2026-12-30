import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Task Categories',
};

export default function TaskCategoriesLayout({ children }: { children: ReactNode }) {
  return children;
}
