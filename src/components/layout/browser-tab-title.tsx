'use client';

import { createContext, useContext, useEffect, type ReactNode } from 'react';

const PageTitleContext = createContext(false);

export function PageTitleScope({ children }: { children: ReactNode }) {
  return <PageTitleContext.Provider value>{children}</PageTitleContext.Provider>;
}

/** Authenticated screen headings can depend on data loaded after navigation. */
export function BrowserTabTitle({ title, section }: { title: string; section?: string }) {
  const enabled = useContext(PageTitleContext);

  useEffect(() => {
    if (!enabled) return;

    const previousTitle = document.title;
    const pageTitle = section && section !== title
      ? `${title} · ${section} · Timesheet`
      : `${title} · Timesheet`;
    document.title = pageTitle;

    return () => {
      if (document.title === pageTitle) document.title = previousTitle;
    };
  }, [enabled, title, section]);

  return null;
}
