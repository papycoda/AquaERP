import { expect, test, type Page } from '@playwright/test';

const demoPassword = process.env.AQUAERP_DEMO_PASSWORD;
if (!demoPassword || demoPassword.length < 16) {
  throw new Error('Set AQUAERP_DEMO_PASSWORD to a unique value of at least 16 characters for live E2E.');
}

const credentials = {
  employee: { email: 'employee@demo.aquaerp.local', password: demoPassword },
  manager: { email: 'manager@demo.aquaerp.local', password: demoPassword },
  admin: { email: 'admin@demo.aquaerp.local', password: demoPassword },
};

function emailInput(page: Page) {
  return page.locator('input[type="email"]').first();
}

function passwordInput(page: Page) {
  return page.locator('input[type="password"]').first();
}

async function login(page: Page, email: string, password: string) {
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Sign In' })).toBeVisible({ timeout: 60000 });
  await emailInput(page).fill(email);
  await passwordInput(page).fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page).toHaveURL(/\/app\/dashboard$/);
}

async function logout(page: Page) {
  await page.getByRole('button', { name: 'Sign Out' }).click();
  await expect(page).toHaveURL(/\/login$/);
}

async function openFirstAppraisal(page: Page, expectedPathPrefix: string) {
  const appraisalLink = page.locator(`a[href^="${expectedPathPrefix}"]`).first();
  await expect(appraisalLink).toBeVisible();
  const href = await appraisalLink.getAttribute('href');
  if (!href) {
    throw new Error('Expected appraisal link to include an href');
  }
  await appraisalLink.click();
  await expect(page).toHaveURL(new RegExp(`${expectedPathPrefix}/[^/]+$`));
  const appraisalId = href.split('/').filter(Boolean).pop();
  if (!appraisalId) {
    throw new Error(`Could not determine appraisal id from ${href}`);
  }
  return appraisalId;
}

async function fillResponseSet(page: Page, ratingName: RegExp, summary: string) {
  const qualityBlock = page.locator('div').filter({ hasText: 'Quality of Work' }).first();
  await qualityBlock.getByRole('button', { name: ratingName }).click();

  const summaryBlock = page.locator('div').filter({ hasText: 'Overall Summary' }).first();
  await summaryBlock.locator('textarea').first().fill(summary);
}

test.describe('Live role navigation', () => {
  test('shows the right performance navigation for employee, manager, and admin', async ({ page }) => {
    await login(page, credentials.employee.email, credentials.employee.password);
    await expect(page.getByRole('link', { name: 'My Performance' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Team Reviews' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Performance Admin' })).toHaveCount(0);
    await logout(page);

    await login(page, credentials.manager.email, credentials.manager.password);
    await expect(page.getByRole('link', { name: 'My Performance' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Team Reviews' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Performance Admin' })).toHaveCount(0);
    await logout(page);

    await login(page, credentials.admin.email, credentials.admin.password);
    await expect(page.getByRole('link', { name: 'My Performance' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Performance Admin' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'HR Admin' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Team Reviews' })).toHaveCount(0);
  });
});

test.describe.serial('Live performance lifecycle', () => {
  test('employee self-review, manager review, admin publish, and employee acknowledgement all work live', async ({
    page,
  }) => {
    await login(page, credentials.employee.email, credentials.employee.password);
    await page.getByRole('link', { name: 'My Performance' }).click();
    await expect(page.getByRole('heading', { name: 'My Performance' })).toBeVisible();
    const appraisalId = await openFirstAppraisal(page, '/app/performance');

    await expect(page.getByText('Workflow Actions')).toBeVisible();
    await fillResponseSet(page, /Excellent/i, 'Employee self-assessment completed through live E2E.');

    await page.getByRole('button', { name: 'Save Draft' }).click();
    await expect(page.getByText('Draft saved')).toBeVisible();

    await page.getByRole('button', { name: 'Submit Self Review' }).click();
    await expect(page.getByText('Self review submitted')).toBeVisible();
    await expect(page.getByText('Under Review')).toBeVisible();
    await logout(page);

    await login(page, credentials.manager.email, credentials.manager.password);
    await page.goto(`/app/manager/performance/${appraisalId}`);
    await expect(page.getByRole('heading', { name: /Eve Employee appraisal/i })).toBeVisible();
    await fillResponseSet(page, /Very Good/i, 'Manager review submitted through live E2E.');
    await page.getByRole('button', { name: 'Submit Manager Review' }).click();
    await expect(page.getByText('Manager review submitted')).toBeVisible();
    await expect(page.getByText('Ready')).toBeVisible();
    await logout(page);

    await login(page, credentials.admin.email, credentials.admin.password);
    await page.goto(`/app/hr/performance/appraisals/${appraisalId}`);
    await expect(page.getByRole('heading', { name: /Eve Employee appraisal/i })).toBeVisible();
    await page.getByRole('button', { name: 'Publish Appraisal' }).click();
    await expect(page.getByText('Appraisal published')).toBeVisible();
    await expect(page.getByText('Published')).toBeVisible();
    await logout(page);

    await login(page, credentials.employee.email, credentials.employee.password);
    await page.goto(`/app/performance/${appraisalId}`);
    await expect(page.getByRole('button', { name: 'Acknowledge Appraisal' })).toBeVisible();
    await page.getByRole('button', { name: 'Acknowledge Appraisal' }).click();
    await expect(page.getByText('Acknowledgement recorded')).toBeVisible();
    await expect(page.getByText('Acknowledged')).toBeVisible();
  });
});
