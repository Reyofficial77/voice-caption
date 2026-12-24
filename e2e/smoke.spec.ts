import { expect, test } from '@playwright/test';

test('landing page navigates to the studio', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /your voice/i })).toBeVisible();
  await page.getByRole('link', { name: /launch voicecaption/i }).click();
  await expect(page.getByRole('heading', { name: /studio/i })).toBeVisible();
});

test('overlay editor exposes subtitle customization', async ({ page }) => {
  await page.goto('/overlay-editor');
  await expect(page.getByRole('heading', { name: /overlay editor/i })).toBeVisible();
  await expect(page.getByLabel(/font size/i)).toBeVisible();
});
