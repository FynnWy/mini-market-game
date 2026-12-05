import { defineConfig } from '@playwright/test';
import base from './playwright.config';

/**
 * Phone-only browser checks: iPhone Pro and Pro Max portrait viewports in CSS pixels.
 * Specs that pin their own viewport with `test.use` keep it. Run selected specs only, e.g.
 * `npx playwright test -c playwright.mobile.config.ts e2e/purchase-pads.spec.ts --trace off`.
 */
const phone = { deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'en-US' };

export default defineConfig({
  ...base,
  projects: [
    { name: 'iphone-pro', use: { ...phone, viewport: { width: 402, height: 874 } } },
    { name: 'iphone-pro-max', use: { ...phone, viewport: { width: 440, height: 956 } } },
  ],
});
