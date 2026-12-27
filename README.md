# AquaERP — Workforce Operations Platform

A multi-tenant workforce-operations system for consulting/field teams: employees are assigned to client projects and physical sites, clock in and out with GPS validation, log work, submit weekly timesheets, and request leave — while managers and HR approve, review exceptions, and audit everything.

Built as a Django/DRF API with a React/TypeScript frontend. The design philosophy is **soft enforcement**: suspicious activity (outside the geofence, device change, offline clock-in, burst events) is accepted but flagged as an exception for manager review, rather than hard-blocking field staff who may have legitimate reasons.

## Highlights

- **Multi-tenant by organization** — orgs contain legal entities, departments, employees, clients, projects, tasks, and client sites; every query is scoped to the requester's org.
- **Geofenced attendance** — clock in/out (including breaks) validated against the client site's coordinates and radius using haversine distance, with per-assignment policies: `CAPTURE_ONLY`, `STRICT_SITE`, and `ADHOC`.
- **Offline-first clocking** — the frontend queues attendance events offline and syncs later; late/burst events are detected server-side and flagged.
- **Exception engine** — GPS missing/poor accuracy, device changed, overlapping session, out-without-in, outside geofence, offline clock, burst events, missing clock-out, worklog exceeding attendance — each with a severity and a manager resolution flow.
- **Timesheets & work logs** — weekly timesheets with submit/approve/reject (and bulk-approve for clean weeks), locked once submitted; manual work logs against projects/tasks.
- **Leave management** — leave types, balances, working-day computation that excludes public holidays (synced from the Nager.Date API), and manager approvals.
- **Role-based consoles** — Employee, Manager, and HR/Admin experiences with route- and API-level permission checks.
- **Audit trail** — an `AuditLog` records actor, action, entity, and before/after state for system actions.
- **Security defaults** — token authentication, login throttling, CORS/CSRF allow-lists, secure-cookie/HSTS settings driven by environment, and CI running Ruff, Bandit, pip-audit, Django deploy checks, and backend + frontend tests.

## Tech Stack

| Layer | Technology |
|---|---|
| Backend | Python 3.12, Django 5, Django REST Framework, drf-spectacular (OpenAPI), django-filter, django-cors-headers |
| Database | PostgreSQL (psycopg), optional SQLite fallback for local smoke tests |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, Zustand, Axios, Zod |
| Testing / quality | Django test suite, Vitest + Testing Library, Ruff, Bandit, pip-audit, pre-commit, GitHub Actions CI |

## Project Structure

```
AquaERP/
├── workops/        # Django project: settings, root URLs, WSGI/ASGI
├── core/           # Org, legal entities, departments, users, employee profiles,
│                   # clients, projects, tasks, client sites, assignments, permissions
├── attendance/     # Clock events, geofencing, daily/weekly summaries
├── worklogs/       # Manual time entries against projects/tasks
├── timesheets/     # Weekly timesheet workflow and approvals
├── leave/          # Leave types, balances, requests
├── holidays/       # Public holidays + sync_holidays management command
├── exceptions/     # Exception flags and resolution
├── hr/             # HR/admin API: people, legal entities, leave administration
├── audit/          # Audit log model and service
├── frontend/       # React + TypeScript SPA (employee / manager / HR consoles)
└── docs/plans/     # Design and implementation plans
```

## Getting Started

### Backend

```bash
git clone https://github.com/papycoda/AquaERP.git
cd AquaERP
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env            # then edit .env (see below)
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver
```

API: `http://localhost:8000/api/` · OpenAPI schema: `/api/schema/` · Docs: `/api/docs/` · Admin: `/admin/`

### Environment (`.env`)

Copy `.env.example` and set real values — never commit your `.env`:

```env
SECRET_KEY=replace-with-a-long-random-secret
DEBUG=True
ALLOWED_HOSTS=localhost,127.0.0.1
DB_NAME=workops
DB_USER=postgres
DB_PASSWORD=your-database-password
DB_HOST=localhost
DB_PORT=5432
TIME_ZONE=Africa/Lagos
CORS_ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
CSRF_TRUSTED_ORIGINS=http://localhost:8000,http://localhost:5173
LOGIN_THROTTLE_RATE=10/minute
USE_SQLITE=False   # optional SQLite fallback for local smoke tests
```

### Frontend

```bash
cd frontend
cp .env.example .env   # VITE_API_BASE_URL, defaults to the local API
npm install
npm run dev            # http://localhost:5173
```

### Seed data & holidays

Create the initial org structure (organization → legal entities/departments → users and employee profiles → clients/projects/sites → assignments) via the Django admin, then sync public holidays:

```bash
python manage.py sync_holidays --org-id <org-uuid> --year 2025 --country-code NG
```

## API Overview

Authentication is DRF token auth: `POST /api/auth/login/` returns a token; send it as `Authorization: Token <token>`.

| Area | Endpoints |
|---|---|
| Auth / context | `POST /api/auth/login/`, `POST /api/auth/logout/`, `GET /api/me/`, `GET /api/assignments/active/`, `GET /api/clients/`, `GET /api/projects/`, `GET /api/sites/` |
| Attendance | `POST /api/attendance/events/`, `GET /api/attendance/day/`, `GET /api/attendance/week/` |
| Work logs | `POST /api/worklogs/`, `GET /api/worklogs/week/` |
| Timesheets | `GET /api/timesheets/current/`, `GET /api/timesheets/submitted/`, `POST /api/timesheets/<id>/submit/`, `.../approve/`, `.../reject/`, `POST /api/timesheets/bulk-approve/` |
| Leave | `GET /api/leave/types/`, `GET /api/leave/balances/`, `GET/POST /api/leave/requests/`, `POST /api/leave/requests/<id>/approve/`, `.../reject/` |
| Holidays | `GET /api/holidays/`, `POST /api/holidays/import/`, `GET /api/holidays/impact/`, `POST /api/holidays/override/` |
| Exceptions | `GET /api/exceptions/`, `GET /api/exceptions/<id>/`, `POST /api/exceptions/<id>/resolve/` |
| HR admin | `GET /api/hr/people/`, `GET /api/hr/legal-entities/`, leave type/balance/request administration under `/api/hr/leave/` |
| Manager | `GET /api/manager/team/status/` |

Example — clock in with GPS:

```bash
curl -X POST http://localhost:8000/api/attendance/events/ \
  -H "Authorization: Token <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "assignment_id": "<assignment-uuid>",
    "type": "IN",
    "client_ts": "2025-01-15T08:00:00Z",
    "lat": 6.5244,
    "lng": 3.3792,
    "accuracy_m": 15,
    "device_id": "device-123"
  }'
```

Full request/response schemas are in the OpenAPI docs at `/api/docs/` when the server is running.

## Roles & Permissions

- **EMPLOYEE** — own attendance, work logs, timesheets, and leave.
- **MANAGER** — additionally approves team timesheets/leave and resolves exceptions.
- **ADMIN (HR)** — additionally manages people, assignments, holidays, and leave administration.

Enforced in the API (`IsOrgMember`, `IsEmployeeSelfOrManagerOrAdmin`, `IsManagerOfEmployee`, `IsManagerOrAdmin`, `IsOrgAdmin`) and mirrored in the frontend routing.

## Tests & Quality Checks

```bash
python manage.py test          # backend tests
ruff check . && bandit -r .    # lint + security scan
pip-audit                      # dependency audit
python manage.py check --deploy
cd frontend && npm run test && npm run build
```

CI (`.github/workflows/ci.yml`) runs all of the above against PostgreSQL 16 on every push and pull request.

## Status

MVP under active development. The core employee/manager flows and the HR people, holidays, and leave consoles are functional; a few HR pages (reports, settings, work assignments/clients/projects) are placeholders pending implementation, with design plans in `docs/plans/`.

## License

No license has been added yet — all rights reserved by the author.
