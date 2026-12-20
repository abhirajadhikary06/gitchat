import { test, expect } from '@playwright/test';

test('home page renders GitChat', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/GitChat/i);
});
