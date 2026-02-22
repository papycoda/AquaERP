import { expect, test, type Page, type Route } from '@playwright/test';
import { mockApi } from './support/mockApi';

function emailInput(page: Page) {
  return page.locator('input[type="email"]').first();
}

function passwordInput(page: Page) {
  return page.locator('input[type="password"]').first();
}

async function json(route: Route, body: unknown, status = 200): Promise<void> {
  await route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body)
  });
}

async function loginAsAdmin(page: Page) {
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Sign In' })).toBeVisible({ timeout: 60000 });
  await emailInput(page).fill('admin@aquaerp.test');
  await passwordInput(page).fill('password123');
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page).toHaveURL(/\/app\/dashboard$/);
}

async function mockWeeklyReportData(page: Page) {
  const now = '2026-02-22T12:00:00.000Z';

  const people = [
    {
      id: 'emp-admin',
      org: 'org-e2e',
      user_id: 'user-admin',
      user: {
        id: 'user-admin',
        email: 'admin@aquaerp.test',
        first_name: 'Ada',
        last_name: 'Admin',
        full_name: 'Ada Admin',
        is_active: true
      },
      primary_legal_entity: 'le-1',
      legal_entity_name: 'Main Entity',
      role: 'ADMIN',
      is_active: true,
      created_at: '2026-01-15T10:00:00.000Z',
      updated_at: now
    },
    {
      id: 'emp-a',
      org: 'org-e2e',
      user_id: 'user-a',
      user: {
        id: 'user-a',
        email: 'john.a@aquaerp.test',
        first_name: 'John',
        last_name: 'A',
        full_name: 'John A',
        is_active: true
      },
      primary_legal_entity: 'le-1',
      legal_entity_name: 'Main Entity',
      role: 'EMPLOYEE',
      is_active: true,
      created_at: '2026-02-10T10:00:00.000Z',
      updated_at: now
    },
    {
      id: 'emp-b',
      org: 'org-e2e',
      user_id: 'user-b',
      user: {
        id: 'user-b',
        email: 'john.b@aquaerp.test',
        first_name: 'John',
        last_name: 'B',
        full_name: 'John B',
        is_active: true
      },
      primary_legal_entity: 'le-1',
      legal_entity_name: 'Main Entity',
      role: 'EMPLOYEE',
      is_active: true,
      created_at: '2026-02-18T10:00:00.000Z',
      updated_at: now
    },
    {
      id: 'emp-c',
      org: 'org-e2e',
      user_id: 'user-c',
      user: {
        id: 'user-c',
        email: 'john.c@aquaerp.test',
        first_name: 'John',
        last_name: 'C',
        full_name: 'John C',
        is_active: true
      },
      primary_legal_entity: 'le-1',
      legal_entity_name: 'Main Entity',
      role: 'EMPLOYEE',
      is_active: true,
      created_at: '2026-02-24T10:00:00.000Z',
      updated_at: now
    },
    {
      id: 'emp-exit',
      org: 'org-e2e',
      user_id: 'user-exit',
      user: {
        id: 'user-exit',
        email: 'exited@aquaerp.test',
        first_name: 'Ex',
        last_name: 'Employee',
        full_name: 'Ex Employee',
        is_active: false
      },
      primary_legal_entity: 'le-1',
      legal_entity_name: 'Main Entity',
      role: 'EMPLOYEE',
      is_active: false,
      created_at: '2025-11-05T10:00:00.000Z',
      updated_at: now,
      exit_date: '2026-02-19',
      exit_reason: 'RESIGNATION',
      property_retrieved: true
    }
  ];

  const leaveRequests = [
    {
      id: 'lr-1',
      org: 'org-e2e',
      employee: 'emp-a',
      leave_type: 'lt-sick',
      leave_type_name: 'Sick Leave',
      start_date: '2026-02-11',
      end_date: '2026-02-11',
      working_days: 1,
      status: 'APPROVED'
    },
    {
      id: 'lr-2',
      org: 'org-e2e',
      employee: 'emp-b',
      leave_type: 'lt-annual',
      leave_type_name: 'Annual Leave',
      start_date: '2026-02-18',
      end_date: '2026-02-18',
      working_days: 1,
      status: 'PENDING'
    },
    {
      id: 'lr-3',
      org: 'org-e2e',
      employee: 'emp-c',
      leave_type: 'lt-annual',
      leave_type_name: 'Annual Leave',
      start_date: '2026-02-25',
      end_date: '2026-02-25',
      working_days: 1,
      status: 'PENDING'
    }
  ];

  const flightsByWeek: Record<string, Array<Record<string, string | number>>> = {
    '2026-02-09': [
      {
        id: 'f-0701',
        week_start: '2026-02-09',
        employee: 'emp-a',
        employee_name: 'John A',
        destination: 'Abuja',
        cost: 50000,
        created_at: now,
        updated_at: now
      }
    ],
    '2026-02-16': [
      {
        id: 'f-0801',
        week_start: '2026-02-16',
        employee: 'emp-a',
        employee_name: 'John A',
        destination: 'Kano',
        cost: 60000,
        created_at: now,
        updated_at: now
      },
      {
        id: 'f-0802',
        week_start: '2026-02-16',
        employee: 'emp-b',
        employee_name: 'John B',
        destination: 'Port Harcourt',
        cost: 90000,
        created_at: now,
        updated_at: now
      }
    ],
    '2026-02-23': []
  };

  await page.route('**/api/hr/people/', async (route) => {
    if (route.request().method().toUpperCase() !== 'GET') return route.continue();
    return json(route, people);
  });

  await page.route('**/api/hr/leave/requests/', async (route) => {
    if (route.request().method().toUpperCase() !== 'GET') return route.continue();
    return json(route, leaveRequests);
  });

  await page.route('**/api/hr/flights/**', async (route) => {
    const request = route.request();
    const method = request.method().toUpperCase();
    const url = new URL(request.url());

    if (method === 'GET' && url.pathname === '/api/hr/flights/') {
      const weekStart = url.searchParams.get('week_start') || '';
      return json(route, flightsByWeek[weekStart] ?? []);
    }

    if (method === 'POST' && url.pathname === '/api/hr/flights/bulk/') {
      const payload = request.postDataJSON() as {
        week_start: string;
        flights: Array<{ employee: string; destination: string; cost: number }>;
      };
      const saved = payload.flights.map((flight, index) => ({
        id: `bulk-${index + 1}`,
        week_start: payload.week_start,
        employee: flight.employee,
        employee_name: flight.employee,
        destination: flight.destination,
        cost: flight.cost,
        created_at: now,
        updated_at: now
      }));
      flightsByWeek[payload.week_start] = saved;
      return json(route, { week_start: payload.week_start, flights: saved }, 201);
    }

    if (method === 'DELETE' && url.pathname.startsWith('/api/hr/flights/')) {
      return json(route, { ok: true });
    }

    return route.continue();
  });
}

async function expectWeekData(
  page: Page,
  expected: { week: string; newHires: number; exits: number; flights: number }
) {
  await expect(page).toHaveURL(new RegExp(`week=${expected.week}`));
  await expect(page.getByText(`New hires: ${expected.newHires}`)).toBeVisible();
  await expect(page.getByText(`Exits: ${expected.exits}`)).toBeVisible();
  await expect(page.getByRole('heading', { name: `Flights This Week (${expected.flights})` })).toBeVisible();
}

test.describe('HR Weekly Report Stress', () => {
  test('keeps forward/back navigation stable and data aligned by week', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => {
      pageErrors.push(error.message);
    });

    await mockApi(page, 'ADMIN');
    await mockWeeklyReportData(page);
    await loginAsAdmin(page);

    await page.goto('/app/hr/weekly-report?week=2026-W08');
    await expect(page.getByRole('heading', { name: 'Weekly HR Report' })).toBeVisible();
    await expectWeekData(page, { week: '2026-W08', newHires: 1, exits: 1, flights: 2 });

    // Back one week and verify data switched.
    await page.getByRole('button', { name: '<' }).click();
    await expectWeekData(page, { week: '2026-W07', newHires: 1, exits: 0, flights: 1 });

    // Forward two weeks and verify data switched.
    await page.getByRole('button', { name: '>' }).click();
    await page.getByRole('button', { name: '>' }).click();
    await expectWeekData(page, { week: '2026-W09', newHires: 1, exits: 0, flights: 0 });

    // Stress forward/back buttons repeatedly.
    for (let i = 0; i < 8; i += 1) {
      await page.getByRole('button', { name: '>' }).click();
      await expect(page.getByRole('heading', { name: 'Weekly HR Report' })).toBeVisible();
      await expect(page.getByRole('heading', { name: /Flights This Week \(\d+\)/ })).toBeVisible();
    }

    for (let i = 0; i < 8; i += 1) {
      await page.getByRole('button', { name: '<' }).click();
      await expect(page.getByRole('heading', { name: 'Weekly HR Report' })).toBeVisible();
      await expect(page.getByRole('heading', { name: /Flights This Week \(\d+\)/ })).toBeVisible();
    }

    // Back to known week to ensure state remains coherent after stress.
    await expectWeekData(page, { week: '2026-W09', newHires: 1, exits: 0, flights: 0 });

    expect(pageErrors).toEqual([]);
  });
});

