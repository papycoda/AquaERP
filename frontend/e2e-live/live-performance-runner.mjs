import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const demoPassword = process.env.AQUAERP_DEMO_PASSWORD;
if (!demoPassword || demoPassword.length < 16) {
  throw new Error('Set AQUAERP_DEMO_PASSWORD to a unique value of at least 16 characters for live E2E.');
}

const credentials = {
  employee: { email: 'employee@demo.aquaerp.local', password: demoPassword },
  manager: { email: 'manager@demo.aquaerp.local', password: demoPassword },
  admin: { email: 'admin@demo.aquaerp.local', password: demoPassword },
};

const baseURL = (process.env.E2E_BASE_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const cdpURL = process.env.E2E_CDP_URL || 'http://127.0.0.1:9222';
const artifactDir = path.resolve(process.cwd(), 'output', 'playwright');

const runtimeIssues = {
  pageErrors: [],
  serverErrors: [],
};

function describeTarget(target) {
  return target instanceof RegExp ? target.toString() : String(target);
}

function fieldByLabel(page, labelText, tagName) {
  return page
    .locator(
      `xpath=(//label[contains(normalize-space(), "${labelText}")]/following-sibling::${tagName}[1] | //label[contains(normalize-space(), "${labelText}")]/following-sibling::*[1]//${tagName}[1])[1]`,
    )
    .first();
}

async function ensureVisible(locator, description, timeout = 30000) {
  await locator.waitFor({ state: 'visible', timeout });
}

async function ensureHidden(locator, description, timeout = 10000) {
  try {
    await locator.waitFor({ state: 'hidden', timeout });
  } catch {
    const count = await locator.count();
    assert.equal(count, 0, `${description} should not be visible`);
  }
}

async function waitForURL(page, pattern, timeout = 30000) {
  await page.waitForURL(pattern, { timeout, waitUntil: 'commit' });
}

async function gotoPath(page, appPath) {
  const target = appPath.startsWith('http') ? appPath : `${baseURL}${appPath}`;
  try {
    await page.goto(target, { waitUntil: 'domcontentloaded' });
  } catch (error) {
    const message = String(error);
    if (
      !message.includes('net::ERR_ABORTED') &&
      !message.includes('interrupted by another navigation')
    ) {
      throw error;
    }
  }
  await page.waitForLoadState('domcontentloaded');
}

async function goToLogin(page) {
  if (/\/login$/.test(page.url())) {
    await waitForURL(page, /\/login$/);
    return;
  }
  await gotoPath(page, '/login');
  await waitForURL(page, /\/login$/);
}

async function saveArtifact(page, name) {
  await fs.mkdir(artifactDir, { recursive: true });
  const filePath = path.join(artifactDir, name);
  await page.screenshot({ path: filePath, fullPage: true });
  return filePath;
}

async function setInputValue(locator, value, label) {
  await ensureVisible(locator, `${label} input`);
  await locator.click();
  await locator.press('Control+A');
  await locator.press('Delete');
  await locator.type(value, { delay: 20 });

  let currentValue = await locator.inputValue();
  if (currentValue === value) {
    return;
  }

  await locator.evaluate((element, nextValue) => {
    const input = element;
    input.value = nextValue;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);

  currentValue = await locator.inputValue();
  assert.equal(currentValue, value, `${label} input did not accept the expected value`);
}

async function waitForEnabled(locator, description, timeout = 15000) {
  await ensureVisible(locator, description, timeout);
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (await locator.isEnabled()) {
      return;
    }
    await delay(250);
  }
  throw new Error(`${description} did not become enabled within ${timeout}ms`);
}

async function waitForText(page, text, timeout = 20000) {
  const locator = page.getByText(text).first();
  await ensureVisible(locator, `text ${describeTarget(text)}`, timeout);
  return locator;
}

async function waitForHeading(page, text, timeout = 30000) {
  const locator = page.getByRole('heading', { name: text }).first();
  await ensureVisible(locator, `heading ${describeTarget(text)}`, timeout);
  return locator;
}

async function login(page, email, password, expectedPathPattern = /\/app\/dashboard$/) {
  await goToLogin(page);
  await waitForHeading(page, 'Sign In');
  await setInputValue(page.locator('input[autocomplete="email"]').first(), email, 'email');
  await setInputValue(
    page.locator('input[autocomplete="current-password"]').first(),
    password,
    'password',
  );
  await page.getByRole('button', { name: 'Sign In' }).click();
  await waitForURL(page, expectedPathPattern);
}

async function logout(page) {
  await ensureVisible(page.getByRole('button', { name: 'Sign Out' }), 'sign out button');
  await page.getByRole('button', { name: 'Sign Out' }).click();
  await waitForURL(page, /\/login$/);
  await page.waitForLoadState('domcontentloaded');
}

async function openFirstAppraisal(page, expectedPathPrefix) {
  const appraisalLink = page.locator(`a[href^="${expectedPathPrefix}/"]`).first();
  await ensureVisible(appraisalLink, `appraisal link for ${expectedPathPrefix}`);
  const href = await appraisalLink.getAttribute('href');
  assert.ok(href, `Expected an appraisal link href for ${expectedPathPrefix}`);
  await appraisalLink.click();
  await waitForURL(page, new RegExp(`${expectedPathPrefix}/[^/]+$`));
  const appraisalId = href.split('/').filter(Boolean).pop();
  assert.ok(appraisalId, `Expected to extract an appraisal id from ${href}`);
  return appraisalId;
}

async function fillResponseSet(page, ratingNamePattern, summary) {
  const qualityBlock = page.locator('div').filter({ hasText: 'Quality of Work' }).first();
  await qualityBlock.getByRole('button', { name: ratingNamePattern }).click();

  const summaryBlock = page.locator('div').filter({ hasText: 'Overall Summary' }).first();
  await summaryBlock.locator('textarea').first().fill(summary);
}

async function smokePages(page, pages) {
  for (const pageConfig of pages) {
    await gotoPath(page, pageConfig.path);
    await waitForHeading(page, pageConfig.heading, pageConfig.timeout ?? 30000);
    if (pageConfig.extraText) {
      await waitForText(page, pageConfig.extraText, pageConfig.timeout ?? 30000);
    }
  }
}

async function verifyNavigation(page) {
  console.log('Checking role-scoped navigation...');

  await login(page, credentials.employee.email, credentials.employee.password);
  await ensureVisible(
    page.getByRole('link', { name: 'My Performance' }),
    'employee My Performance link',
  );
  await ensureHidden(
    page.getByRole('link', { name: 'Team Reviews' }),
    'employee Team Reviews link',
  );
  await ensureHidden(
    page.getByRole('link', { name: 'Performance Admin' }),
    'employee Performance Admin link',
  );
  await logout(page);

  await login(page, credentials.manager.email, credentials.manager.password, /\/app\/manager$/);
  await ensureVisible(
    page.getByRole('link', { name: 'My Performance' }),
    'manager My Performance link',
  );
  await ensureVisible(
    page.getByRole('link', { name: 'Team Reviews' }),
    'manager Team Reviews link',
  );
  await ensureHidden(
    page.getByRole('link', { name: 'Performance Admin' }),
    'manager Performance Admin link',
  );
  await logout(page);

  await login(page, credentials.admin.email, credentials.admin.password);
  await ensureVisible(
    page.getByRole('link', { name: 'My Performance' }),
    'admin My Performance link',
  );
  await ensureVisible(
    page.getByRole('link', { name: 'Performance Admin' }),
    'admin Performance Admin link',
  );
  await ensureVisible(page.getByRole('link', { name: 'HR Admin' }), 'admin HR Admin link');
  await ensureHidden(
    page.getByRole('link', { name: 'Team Reviews' }),
    'admin Team Reviews link',
  );
  await logout(page);
}

async function verifyEmployeeCoreFlow(page) {
  console.log('Running employee dashboard, clock, timesheet, leave, notifications, and self-review flow...');

  await login(page, credentials.employee.email, credentials.employee.password);
  await waitForText(page, /Today's Status/i);
  await waitForText(page, /Clock In\/Out/i);

  await gotoPath(page, '/app/clock');
  await waitForText(page, 'Clock Actions');
  await waitForText(page, 'Select Assignment');
  const assignmentSelect = fieldByLabel(page, 'Select Assignment', 'select');
  await ensureVisible(assignmentSelect, 'clock assignment select');
  const selectedAssignment = await assignmentSelect.inputValue();
  if (!selectedAssignment) {
    const optionValues = await assignmentSelect
      .locator('option')
      .evaluateAll((options) => options.map((option) => option.value).filter(Boolean));
    assert.ok(optionValues.length > 0, 'Expected at least one active assignment option');
    await assignmentSelect.selectOption(optionValues[0]);
  }

  const clockInButton = page.getByRole('button', { name: 'Clock In' });
  await waitForEnabled(clockInButton, 'Clock In button');
  await clockInButton.click();
  await waitForHeading(page, 'Confirm Clock Event');
  await setInputValue(
    fieldByLabel(page, 'What are you working on?', 'textarea'),
    'Live E2E shift start for release-readiness validation.',
    'clock in work summary',
  );
  await page.getByRole('button', { name: 'Confirm' }).click();
  await waitForText(page, /Clocked in\. Work context saved for this shift\.|Clock-in queued offline\./i);

  const clockOutButton = page.getByRole('button', { name: 'Clock Out' });
  await waitForEnabled(clockOutButton, 'Clock Out button');
  await clockOutButton.click();
  await waitForHeading(page, 'Confirm Clock Event');
  await page.getByRole('button', { name: 'Confirm' }).click();
  await waitForText(page, /Clocked out successfully\.|Clock-out queued offline\./i);
  await waitForText(page, "Today's Events");

  await gotoPath(page, '/app/timesheet');
  await waitForHeading(page, 'Timesheet');
  const submitButton = page.getByRole('button', { name: /Submit for Approval|Resubmit/i });
  await waitForEnabled(submitButton, 'timesheet submit button');
  await submitButton.click();
  await waitForHeading(page, 'Submit Timesheet');
  await page.getByRole('button', { name: 'Confirm Submit' }).click();
  await waitForText(page, 'Awaiting Manager Approval');

  await gotoPath(page, '/app/leave');
  await waitForText(page, 'Leave Balances');
  await page.getByRole('button', { name: '+ Request Leave' }).click();
  await waitForHeading(page, 'Request Leave');
  await setInputValue(
    fieldByLabel(page, 'Reason (optional)', 'textarea'),
    'Live E2E leave request for release-readiness validation.',
    'leave reason',
  );
  await page.getByRole('button', { name: 'Submit Request' }).click();
  await ensureHidden(page.getByRole('heading', { name: 'Request Leave' }), 'request leave modal');
  await waitForText(page, 'Live E2E leave request for release-readiness validation.');

  await gotoPath(page, '/app/notifications');
  await waitForHeading(page, 'Notifications');
  const settingsButton = page.getByRole('button', { name: 'Settings' });
  await ensureVisible(settingsButton, 'notification settings button');
  await settingsButton.click();

  await gotoPath(page, '/app/performance');
  await waitForHeading(page, 'My Performance');
  const appraisalId = await openFirstAppraisal(page, '/app/performance');
  await waitForText(page, 'Workflow Actions');
  await fillResponseSet(
    page,
    /Excellent/i,
    'Employee self-assessment completed through full live release validation.',
  );
  await page.getByRole('button', { name: 'Save Draft' }).click();
  await waitForText(page, 'Draft saved');
  await page.getByRole('button', { name: 'Submit Self Review' }).click();
  await waitForText(page, 'Self review submitted');
  await waitForText(page, /^Under Review$/i);
  await logout(page);

  return appraisalId;
}

async function verifyManagerCoreFlow(page, appraisalId) {
  console.log('Running manager dashboard, team, timesheet approval, leave approval, exceptions, and review flow...');

  await login(page, credentials.manager.email, credentials.manager.password, /\/app\/manager$/);
  await waitForText(page, /Welcome back,/i);

  await gotoPath(page, '/app/manager/team');
  await waitForHeading(page, 'Team Status');
  await waitForText(page, /Direct Reports/i);
  await waitForText(page, /Eve Employee/i);

  await gotoPath(page, '/app/manager/timesheets');
  await waitForHeading(page, 'Submitted Timesheets');
  const approveTimesheetButton = page.getByRole('button', { name: /^Approve$/ }).first();
  await waitForEnabled(approveTimesheetButton, 'manager approve timesheet button');
  await approveTimesheetButton.click();
  await waitForText(page, 'Timesheet approved');

  await gotoPath(page, '/app/manager/leave');
  await waitForHeading(page, 'Leave Requests');
  const approveLeaveButton = page.getByRole('button', { name: 'Approve' }).first();
  await waitForEnabled(approveLeaveButton, 'manager approve leave button');
  await approveLeaveButton.click();
  await waitForText(page, 'Leave request approved');

  await gotoPath(page, '/app/manager/exceptions');
  await waitForHeading(page, 'Exceptions');
  const resolveButton = page.getByRole('button', { name: /^Resolve$/ }).first();
  await waitForEnabled(resolveButton, 'manager resolve exception button');
  await resolveButton.click();
  await waitForHeading(page, 'Resolve Exception');
  const resolveModal = page.getByRole('dialog').last();
  await resolveModal.getByRole('button', { name: /^Resolve$/ }).click();
  await waitForText(page, 'Exception resolved');

  await gotoPath(page, `/app/manager/performance/${appraisalId}`);
  await waitForHeading(page, /Eve Employee appraisal/i);
  await fillResponseSet(
    page,
    /Very Good/i,
    'Manager review submitted through full live release validation.',
  );
  await page.getByRole('button', { name: 'Submit Manager Review' }).click();
  await waitForText(page, 'Manager review submitted');
  await waitForText(page, /^Ready$/i);
  await logout(page);
}

async function verifyAdminCoreFlow(page, appraisalId) {
  console.log('Running admin HR smoke coverage and publication flow...');

  await login(page, credentials.admin.email, credentials.admin.password);
  await ensureVisible(page.getByRole('link', { name: 'HR Admin' }), 'HR Admin nav link');

  await smokePages(page, [
    { path: '/app/hr', heading: 'Ops Console: HR' },
    { path: '/app/hr/people', heading: 'People' },
    { path: '/app/hr/leave/requests', heading: 'Leave Requests (View Only)' },
    { path: '/app/hr/leave/balances', heading: 'Leave Balances' },
    { path: '/app/hr/leave/policies', heading: 'Leave Policies' },
    { path: '/app/hr/work/clients', heading: 'Work Clients and Sites' },
    { path: '/app/hr/work/projects', heading: 'Work Projects' },
    { path: '/app/hr/work/assignments', heading: 'Work Assignments', timeout: 45000 },
    { path: '/app/hr/holidays', heading: 'Holidays' },
    { path: '/app/hr/settings', heading: 'HR Settings' },
    { path: '/app/hr/reports', heading: 'HR Reports' },
    { path: '/app/hr/weekly-report', heading: 'Weekly HR Report' },
    { path: '/app/hr/approvals', heading: 'User Approval' },
    { path: '/app/hr/performance', heading: 'Performance Admin' },
    { path: '/app/hr/performance/cycles', heading: 'Performance Cycles' },
    { path: '/app/hr/performance/templates', heading: 'Performance Templates' },
  ]);

  await gotoPath(page, `/app/hr/performance/appraisals/${appraisalId}`);
  await waitForHeading(page, /Eve Employee appraisal/i);
  await page.getByRole('button', { name: 'Publish Appraisal' }).click();
  await waitForText(page, 'Appraisal published');
  await waitForText(page, /^Published$/i);
  await logout(page);
}

async function verifyEmployeeAcknowledgement(page, appraisalId) {
  console.log('Running employee acknowledgement flow...');

  await login(page, credentials.employee.email, credentials.employee.password);
  await gotoPath(page, `/app/performance/${appraisalId}`);
  const acknowledgeButton = page.getByRole('button', { name: 'Acknowledge Appraisal' });
  await waitForEnabled(acknowledgeButton, 'employee acknowledge appraisal button');
  await acknowledgeButton.click();
  await ensureHidden(acknowledgeButton, 'employee acknowledge appraisal button');
  await waitForText(page, /^Acknowledged$/i);
  await logout(page);
}

function installRuntimeObservers(page) {
  page.on('pageerror', (error) => {
    runtimeIssues.pageErrors.push(error.message);
    console.error(`Page error: ${error.message}`);
  });

  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') {
      console.error(`Browser console ${message.type()}: ${message.text()}`);
    }
  });

  page.on('requestfailed', (request) => {
    const failure = request.failure()?.errorText || 'unknown';
    if (!failure.includes('ERR_ABORTED')) {
      console.error(`Request failed: ${request.method()} ${request.url()} :: ${failure}`);
    }
  });

  page.on('response', async (response) => {
    const status = response.status();
    const url = response.url();
    const shouldLog =
      status >= 400 ||
      /\/api\/auth\//.test(url) ||
      /\/api\/notifications\//.test(url) ||
      /\/api\/attendance\//.test(url) ||
      /\/api\/timesheets\//.test(url) ||
      /\/api\/leave\//.test(url) ||
      /\/api\/exceptions\//.test(url) ||
      /\/api\/hr\//.test(url) ||
      /\/api\/performance\//.test(url);

    if (!shouldLog) {
      return;
    }

    let body = '';
    if (status >= 400) {
      try {
        body = await response.text();
      } catch {
        body = '<unavailable>';
      }
      if (body.length > 500) {
        body = `${body.slice(0, 500)}...`;
      }
    }

    console.error(
      `Response ${status}: ${response.request().method()} ${url}${body ? ` :: ${body}` : ''}`,
    );

    if (status >= 500) {
      runtimeIssues.serverErrors.push(
        `${response.request().method()} ${url} returned ${status}${body ? ` :: ${body}` : ''}`,
      );
    }
  });
}

function assertNoFatalRuntimeIssues() {
  const pageErrorSummary = runtimeIssues.pageErrors.join('\n- ');
  const serverErrorSummary = runtimeIssues.serverErrors.join('\n- ');

  if (runtimeIssues.pageErrors.length > 0 || runtimeIssues.serverErrors.length > 0) {
    const sections = [];
    if (runtimeIssues.pageErrors.length > 0) {
      sections.push(`Page errors:\n- ${pageErrorSummary}`);
    }
    if (runtimeIssues.serverErrors.length > 0) {
      sections.push(`Server errors:\n- ${serverErrorSummary}`);
    }
    throw new Error(`Fatal runtime issues detected during live sweep.\n${sections.join('\n')}`);
  }
}

async function main() {
  await fs.mkdir(artifactDir, { recursive: true });
  const browser = await chromium.connectOverCDP(cdpURL);
  const context = browser.contexts()[0] ?? (await browser.newContext());
  const page = context.pages()[0] ?? (await context.newPage());

  installRuntimeObservers(page);

  try {
    await context.clearCookies();
    await gotoPath(page, '/login');
    await page.evaluate(() => {
      window.localStorage.clear();
      window.sessionStorage.clear();
    });

    await verifyNavigation(page);
    const appraisalId = await verifyEmployeeCoreFlow(page);
    await verifyManagerCoreFlow(page, appraisalId);
    await verifyAdminCoreFlow(page, appraisalId);
    await verifyEmployeeAcknowledgement(page, appraisalId);
    assertNoFatalRuntimeIssues();

    const successShot = await saveArtifact(page, 'release-readiness-live-success.png');
    console.log(`Live release sweep passed. Screenshot: ${successShot}`);
  } catch (error) {
    const failureShot = await saveArtifact(page, 'release-readiness-live-failure.png').catch(
      () => null,
    );
    if (failureShot) {
      console.error(`Failure screenshot: ${failureShot}`);
    }
    throw error;
  } finally {
    await browser.close();
  }
}

await main();
