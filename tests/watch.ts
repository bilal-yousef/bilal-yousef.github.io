import type { Page } from '@playwright/test';

/** Collects console errors, blocked resources and failed requests. */
export const watch = (page: Page) => {
  const errors: string[] = [];
  // A busy Chrome sometimes skips the animation between two pages and says so here. The page itself simply appears.
  const skipped = /^Transition was (aborted|skipped)/;
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => !skipped.test(e.message) && errors.push(e.message));
  page.on('requestfailed', (r) => errors.push(`failed: ${r.url()}`));
  return errors;
};
