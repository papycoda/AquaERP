# Client UAT Guide

Last verified: April 7, 2026

This guide records the release-readiness validation that was completed locally before client testing.

## Verification Summary

The app was verified with both live browser automation and backend acceptance/API tests.

Live browser sweep:

- employee dashboard, clock in/out, timesheet submit, leave request, notifications, self-review
- manager dashboard, team status, timesheet approval, leave approval, exception resolution, manager review
- admin/HR dashboard and key admin pages, performance publish
- employee acknowledgement of published appraisal

Backend suites:

- `core.tests.test_acceptance`
- `core.tests.test_endpoints_e2e`
- `performance.tests.test_api`

Result:

- Live browser sweep passed end to end
- 54 backend tests passed

Artifacts:

- `output/playwright/release-readiness-live-success.png`
- `output/playwright/release-readiness-live-failure.png`

## Verified Functional Areas

### Employee

Routes exercised:

- `/app/dashboard`
- `/app/clock`
- `/app/timesheet`
- `/app/leave`
- `/app/notifications`
- `/app/performance`

Verified actions:

- view dashboard and day state
- clock in and clock out
- submit current timesheet
- create a leave request
- open notifications and settings
- save and submit self-review

### Manager

Routes exercised:

- `/app/manager`
- `/app/manager/team`
- `/app/manager/timesheets`
- `/app/manager/leave`
- `/app/manager/exceptions`
- `/app/manager/performance/:id`

Verified actions:

- view direct-report team status
- approve submitted timesheet
- approve leave request
- resolve open exception
- complete and submit assigned appraisal review

### Admin / HR

Routes exercised:

- `/app/hr`
- `/app/hr/people`
- `/app/hr/leave/requests`
- `/app/hr/leave/balances`
- `/app/hr/work/clients`
- `/app/hr/work/assignments`
- `/app/hr/holidays`
- `/app/hr/weekly-report`
- `/app/hr/approvals`
- `/app/hr/performance`
- `/app/hr/performance/cycles`
- `/app/hr/performance/templates`
- `/app/hr/performance/appraisals/:id`

Verified actions:

- key HR/admin pages render without major runtime failures
- admin performance oversight pages load
- admin can publish a completed appraisal

Important note:

- the HR/admin coverage above is primarily smoke coverage for page load and major workflow continuity
- the deep write path that was fully exercised live on this pass was performance publication

## Demo Accounts

Local verification uses deterministic demo accounts created by:

- Set `AQUAERP_DEMO_PASSWORD` to a unique secret of at least 16 characters in the environment before seeding. Do not commit or print it.
- `python manage.py seed_demo_e2e`

Accounts:

- Employee: `employee@demo.aquaerp.local`
- Manager: `manager@demo.aquaerp.local`
- Admin: `admin@demo.aquaerp.local`

All three accounts use the secret supplied through `AQUAERP_DEMO_PASSWORD` when seeding.

Seeded tenant data:

- Org: `AquaERP E2E Demo Org`
- Legal entity: `AquaERP Nigeria`
- Departments: `Operations`, `People Operations`
- Appraisal cycle: `H1 2026`
- Appraisal template: `Demo Operations H1 Review`

## How To Re-run Validation

### Frontend build

```powershell
npm.cmd --prefix frontend run build
```

### Full live browser sweep

```powershell
powershell -ExecutionPolicy Bypass -File scripts\run_live_e2e.ps1
```

### Backend acceptance and API suites

```powershell
$env:USE_SQLITE='True'
.\.venv\Scripts\python.exe manage.py test core.tests.test_acceptance core.tests.test_endpoints_e2e performance.tests.test_api -v 2
```

## What The Live Script Does

`scripts/run_live_e2e.ps1` does the following:

1. Sets `USE_SQLITE=True`
2. Runs migrations
3. Reseeds deterministic demo data
4. Starts Django on `127.0.0.1:8000`
5. Serves `frontend/dist` on `127.0.0.1:3000`
6. Launches Edge with CDP on `127.0.0.1:9222`
7. Runs `frontend/e2e-live/live-performance-runner.mjs`

## Recommended Client UAT Focus

For client pilot testing, focus first on these flows:

1. Employee daily use: dashboard, clock, timesheet, leave
2. Manager operational approval: timesheets, leave, exceptions
3. Performance lifecycle: self-review, manager review, admin publish, employee acknowledgement
4. HR/admin navigation: people, assignments, weekly report, approvals, holidays, performance admin

## Guided Demo Scope

The guided client demo build intentionally keeps unfinished HR surfaces out of the
client path. Direct visits to these routes should redirect to stable demo pages:

- `/app/hr/leave/policies`
- `/app/hr/work/projects`
- `/app/hr/settings`
- `/app/hr/reports`

Use `docs/guides/client-demo-script.md` for the current guided walkthrough.

## Known Low-Risk Issue

During logout, a few in-flight polling requests can briefly return `401 Unauthorized` in the browser console.

Current assessment:

- not user-visible in the UI
- does not break logout
- does not corrupt app state
- should be cleaned up, but is not a release blocker for client testing

## Related Guide

For the dedicated performance workflow guide, see:

- `docs/guides/performance-appraisal-user-guide.md`
