import { expect, test, type Page } from '@playwright/test';
import { mockApi } from './support/mockApi';

function emailInput(page: Page) {
  return page.locator('input[type="email"]').first();
}

function passwordInput(page: Page) {
  return page.locator('input[type="password"]').first();
}

function selectByLabel(page: Page, label: string) {
  return page.locator(`xpath=//div[label[normalize-space()="${label}"]]//select`).first();
}

async function loginAsAdmin(page: Page) {
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Sign In' })).toBeVisible({ timeout: 60000 });
  await emailInput(page).fill('admin@aquaerp.test');
  await passwordInput(page).fill('password123');
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page).toHaveURL(/\/app\/dashboard$/);
}

test.describe('HR Assignment Flow', () => {
  test('creates and updates an assignment through HR UI', async ({ page }) => {
    await mockApi(page, 'ADMIN');
    await loginAsAdmin(page);

    await page.goto('/app/hr/work/assignments');
    await expect(page.getByRole('heading', { name: 'Work Assignments' })).toBeVisible();
    await expect(page.getByText('Assignments (1)')).toBeVisible();

    await page.getByRole('button', { name: 'Create Assignment' }).click();

    await selectByLabel(page, 'Employee *').selectOption('emp-2');
    await selectByLabel(page, 'Legal Entity *').selectOption('le-1');
    await selectByLabel(page, 'Client *').selectOption('c-2');
    await expect(selectByLabel(page, 'Project *')).toBeEnabled();
    await selectByLabel(page, 'Project *').selectOption('p-2');
    await selectByLabel(page, 'Site (optional)').selectOption('s-2');
    await selectByLabel(page, 'Policy *').selectOption('STRICT_SITE');
    await page.locator('input[type="date"]').first().fill('2026-02-15');

    await page.locator('button:has-text("Create Assignment")').last().click();

    await expect(page.getByText('Assignment created successfully')).toBeVisible();
    await expect(page.getByText('Assignments (2)')).toBeVisible();
    await expect(page.getByText('Mike Field')).toBeVisible();
    await expect(page.getByText('Strict Site')).toBeVisible();

    await page.getByRole('button', { name: 'Edit' }).first().click();
    await selectByLabel(page, 'Policy').selectOption('ADHOC');
    await page.locator('input[type="date"]').nth(1).fill('2026-03-01');
    await page.getByRole('button', { name: 'Save Changes' }).click();

    await expect(page.getByText('Assignment updated successfully')).toBeVisible();
    await expect(page.getByText('Ad-hoc')).toBeVisible();
  });
});
