import { expect, test, type Page } from '@playwright/test';
import { mockApi } from './support/mockApi';

function emailInput(page: Page) {
  return page.locator('input[type="email"]').first();
}

function passwordInput(page: Page) {
  return page.locator('input[type="password"]').first();
}

test.describe('Authentication', () => {
  test('logs in through the UI and lands in app shell', async ({ page }) => {
    await mockApi(page, 'ADMIN');

    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Sign In' })).toBeVisible({ timeout: 60000 });
    await emailInput(page).fill('admin@aquaerp.test');
    await passwordInput(page).fill('password123');
    await page.getByRole('button', { name: 'Sign In' }).click();

    await expect(page).toHaveURL(/\/app\/dashboard$/);
    await expect(page.getByText('AquaERP')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Dashboard' })).toBeVisible();
  });
});
