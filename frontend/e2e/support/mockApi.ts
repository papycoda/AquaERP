import type { Page, Route } from '@playwright/test';

type UserRole = 'EMPLOYEE' | 'MANAGER' | 'ADMIN';

type EmployeeProfile = {
  id: string;
  org: string;
  user_id: string;
  user: {
    id: string;
    email: string;
    first_name: string;
    last_name: string;
    full_name: string;
    is_active: boolean;
  };
  primary_legal_entity: string;
  legal_entity_name: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

type LegalEntity = {
  id: string;
  org: string;
  name: string;
  code: string;
  created_at: string;
  updated_at: string;
};

type Client = {
  id: string;
  org: string;
  name: string;
  created_at: string;
  updated_at: string;
};

type Project = {
  id: string;
  org: string;
  client: string;
  client_name: string;
  name: string;
  created_at: string;
  updated_at: string;
};

type ClientSite = {
  id: string;
  org: string;
  client: string;
  client_name: string;
  name: string;
  address: string;
  lat: string;
  lng: string;
  radius_m: number;
  created_at: string;
  updated_at: string;
};

type AssignmentPolicy = 'CAPTURE_ONLY' | 'STRICT_SITE' | 'ADHOC';

type Assignment = {
  id: string;
  org: string;
  employee: string;
  employee_name: string;
  legal_entity: string;
  legal_entity_name: string;
  client: string;
  client_name: string;
  project: string;
  project_name: string;
  site?: string;
  site_name?: string;
  policy: AssignmentPolicy;
  start_date?: string;
  end_date?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

type MockDb = {
  people: EmployeeProfile[];
  legalEntities: LegalEntity[];
  clients: Client[];
  projects: Project[];
  sites: ClientSite[];
  assignments: Assignment[];
};

const ORG_ID = 'org-e2e';
const NOW = '2026-02-21T10:00:00.000Z';

function buildDb(): MockDb {
  const legalEntities: LegalEntity[] = [
    {
      id: 'le-1',
      org: ORG_ID,
      name: 'Main Entity',
      code: 'MAIN',
      created_at: NOW,
      updated_at: NOW
    }
  ];

  const clients: Client[] = [
    { id: 'c-1', org: ORG_ID, name: 'Acme Construction', created_at: NOW, updated_at: NOW },
    { id: 'c-2', org: ORG_ID, name: 'Bluewater Logistics', created_at: NOW, updated_at: NOW }
  ];

  const projects: Project[] = [
    {
      id: 'p-1',
      org: ORG_ID,
      client: 'c-1',
      client_name: 'Acme Construction',
      name: 'Bridge Retrofit',
      created_at: NOW,
      updated_at: NOW
    },
    {
      id: 'p-2',
      org: ORG_ID,
      client: 'c-2',
      client_name: 'Bluewater Logistics',
      name: 'Port Inventory Audit',
      created_at: NOW,
      updated_at: NOW
    }
  ];

  const sites: ClientSite[] = [
    {
      id: 's-1',
      org: ORG_ID,
      client: 'c-1',
      client_name: 'Acme Construction',
      name: 'Lagos Yard',
      address: 'Dock 4',
      lat: '6.4500000',
      lng: '3.3900000',
      radius_m: 150,
      created_at: NOW,
      updated_at: NOW
    },
    {
      id: 's-2',
      org: ORG_ID,
      client: 'c-2',
      client_name: 'Bluewater Logistics',
      name: 'Tin Can Hub',
      address: 'Terminal B',
      lat: '6.4300000',
      lng: '3.3600000',
      radius_m: 120,
      created_at: NOW,
      updated_at: NOW
    }
  ];

  const people: EmployeeProfile[] = [
    {
      id: 'emp-admin',
      org: ORG_ID,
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
      created_at: NOW,
      updated_at: NOW
    },
    {
      id: 'emp-1',
      org: ORG_ID,
      user_id: 'user-1',
      user: {
        id: 'user-1',
        email: 'jane.worker@aquaerp.test',
        first_name: 'Jane',
        last_name: 'Worker',
        full_name: 'Jane Worker',
        is_active: true
      },
      primary_legal_entity: 'le-1',
      legal_entity_name: 'Main Entity',
      role: 'EMPLOYEE',
      is_active: true,
      created_at: NOW,
      updated_at: NOW
    },
    {
      id: 'emp-2',
      org: ORG_ID,
      user_id: 'user-2',
      user: {
        id: 'user-2',
        email: 'mike.field@aquaerp.test',
        first_name: 'Mike',
        last_name: 'Field',
        full_name: 'Mike Field',
        is_active: true
      },
      primary_legal_entity: 'le-1',
      legal_entity_name: 'Main Entity',
      role: 'EMPLOYEE',
      is_active: true,
      created_at: NOW,
      updated_at: NOW
    }
  ];

  const assignments: Assignment[] = [
    {
      id: 'asg-1',
      org: ORG_ID,
      employee: 'emp-1',
      employee_name: 'Jane Worker',
      legal_entity: 'le-1',
      legal_entity_name: 'Main Entity',
      client: 'c-1',
      client_name: 'Acme Construction',
      project: 'p-1',
      project_name: 'Bridge Retrofit',
      site: 's-1',
      site_name: 'Lagos Yard',
      policy: 'CAPTURE_ONLY',
      start_date: '2026-02-01',
      end_date: '',
      is_active: true,
      created_at: NOW,
      updated_at: NOW
    }
  ];

  return { people, legalEntities, clients, projects, sites, assignments };
}

function json(route: Route, body: unknown, status = 200): Promise<void> {
  return route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body)
  });
}

function assignmentById(db: MockDb, id: string): Assignment | undefined {
  return db.assignments.find((item) => item.id === id);
}

function idFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/api\/hr\/assignments\/([^/]+)\/$/);
  return match ? match[1] : null;
}

function buildAuthUser(role: UserRole) {
  const firstName = role === 'ADMIN' ? 'Ada' : role === 'MANAGER' ? 'Manny' : 'Eve';
  const lastName = role === 'ADMIN' ? 'Admin' : role === 'MANAGER' ? 'Manager' : 'Employee';
  const id = role === 'ADMIN' ? 'user-admin' : role === 'MANAGER' ? 'user-manager' : 'user-employee';
  const profileId = role === 'ADMIN' ? 'emp-admin' : role === 'MANAGER' ? 'emp-manager' : 'emp-employee';

  return {
    id,
    email: `${role.toLowerCase()}@aquaerp.test`,
    first_name: firstName,
    last_name: lastName,
    employee_profile: {
      id: profileId,
      role
    }
  };
}

export async function mockApi(page: Page, role: UserRole = 'ADMIN'): Promise<void> {
  const db = buildDb();
  let assignmentCounter = 2;

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const pathname = url.pathname;
    const method = request.method().toUpperCase();

    // Avoid intercepting frontend source files such as /src/api/*.ts.
    if (!pathname.startsWith('/api/')) {
      return route.continue();
    }

    if (pathname === '/api/auth/login/' && method === 'POST') {
      return json(route, {
        token: 'e2e-token',
        user: buildAuthUser(role)
      });
    }

    if (pathname === '/api/auth/logout/' && method === 'POST') {
      return json(route, { message: 'Logged out successfully' });
    }

    if (pathname.startsWith('/api/attendance/day/') && method === 'GET') {
      return json(route, {
        date: '2026-02-21',
        minutes_worked: 0,
        minutes_break: 0,
        status: 'ABSENT',
        flags: []
      });
    }

    if (pathname === '/api/hr/people/' && method === 'GET') {
      return json(route, db.people);
    }

    if (pathname === '/api/hr/legal-entities/' && method === 'GET') {
      return json(route, db.legalEntities);
    }

    if (pathname === '/api/clients/' && method === 'GET') {
      return json(route, db.clients);
    }

    if (pathname === '/api/projects/' && method === 'GET') {
      const clientId = url.searchParams.get('client_id');
      const projects = clientId
        ? db.projects.filter((item) => item.client === clientId)
        : db.projects;
      return json(route, projects);
    }

    if (pathname === '/api/sites/' && method === 'GET') {
      const clientId = url.searchParams.get('client_id');
      const sites = clientId
        ? db.sites.filter((item) => item.client === clientId)
        : db.sites;
      return json(route, sites);
    }

    if (pathname === '/api/hr/assignments/' && method === 'GET') {
      return json(route, {
        count: db.assignments.length,
        next: null,
        previous: null,
        results: db.assignments
      });
    }

    if (pathname === '/api/hr/assignments/' && method === 'POST') {
      const payload = request.postDataJSON() as {
        employee: string;
        legal_entity: string;
        client: string;
        project: string;
        site?: string;
        policy: AssignmentPolicy;
        start_date?: string;
        end_date?: string;
      };

      const employee = db.people.find((item) => item.id === payload.employee);
      const legalEntity = db.legalEntities.find((item) => item.id === payload.legal_entity);
      const client = db.clients.find((item) => item.id === payload.client);
      const project = db.projects.find((item) => item.id === payload.project);
      const site = payload.site ? db.sites.find((item) => item.id === payload.site) : undefined;

      if (!employee || !legalEntity || !client || !project) {
        return json(route, { error: 'Invalid assignment references' }, 400);
      }

      const created: Assignment = {
        id: `asg-${assignmentCounter++}`,
        org: ORG_ID,
        employee: employee.id,
        employee_name: employee.user.full_name,
        legal_entity: legalEntity.id,
        legal_entity_name: legalEntity.name,
        client: client.id,
        client_name: client.name,
        project: project.id,
        project_name: project.name,
        site: site?.id,
        site_name: site?.name,
        policy: payload.policy,
        start_date: payload.start_date || '',
        end_date: payload.end_date || '',
        is_active: true,
        created_at: NOW,
        updated_at: NOW
      };

      db.assignments.unshift(created);
      return json(route, created, 201);
    }

    const assignmentId = idFromPath(pathname);
    if (assignmentId && method === 'PATCH') {
      const existing = assignmentById(db, assignmentId);
      if (!existing) return json(route, { error: 'Assignment not found' }, 404);

      const payload = request.postDataJSON() as {
        site?: string;
        policy?: AssignmentPolicy;
        start_date?: string;
        end_date?: string;
      };

      if (payload.site !== undefined) {
        existing.site = payload.site || undefined;
        existing.site_name = payload.site
          ? db.sites.find((item) => item.id === payload.site)?.name
          : undefined;
      }
      if (payload.policy !== undefined) existing.policy = payload.policy;
      if (payload.start_date !== undefined) existing.start_date = payload.start_date || '';
      if (payload.end_date !== undefined) existing.end_date = payload.end_date || '';
      existing.updated_at = NOW;

      return json(route, existing);
    }

    if (pathname.startsWith('/api/hr/assignments/') && method === 'DELETE') {
      const id = idFromPath(pathname);
      if (id) {
        db.assignments = db.assignments.filter((item) => item.id !== id);
      }
      return json(route, {});
    }

    // Generic no-op responses for endpoints not under test.
    if (method === 'GET') return json(route, []);
    return json(route, {});
  });
}
