# Performance Appraisal User Guide

Last verified: April 7, 2026

This guide covers two things:

1. How the performance appraisal workflow works for employees, managers, and HR/admin users.
2. How to run the local live browser verification that was used to validate the flow end to end.

For the broader cross-module release-readiness guide, see:

- `docs/guides/client-uat-guide.md`

## Verified Status

The following live workflow was verified successfully on April 7, 2026 against the local app stack:

1. Employee logs in and opens `My Performance`.
2. Employee saves a draft self-assessment.
3. Employee submits self-review.
4. Manager logs in and submits the official review.
5. Admin logs in and publishes the appraisal.
6. Employee logs back in and acknowledges the published appraisal.

Verification artifact:

- `output/playwright/performance-live-success.png`

## Demo Accounts

The local live verification uses deterministic demo users created by:

- Set `AQUAERP_DEMO_PASSWORD` to a unique secret of at least 16 characters in the local environment first. Do not commit or print it.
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
- Cycle: `H1 2026`
- Template: `Demo Operations H1 Review`

Important:

- The seed command resets the demo appraisal back to its starting state.
- Each live E2E run begins from a clean seeded appraisal lifecycle.

## Role-Based Navigation

The sidebar is scope-based:

- Employee sees `My Performance`
- Manager sees `My Performance` and `Team Reviews`
- Admin sees `My Performance`, `Performance Admin`, and `HR Admin`

This matches the intended permission split:

- Subject employee authors only self-assessment content
- Assigned manager authors the official review
- HR/admin provides oversight and publication control

## Workflow Rules

The current UI and backend enforce these rules:

- Employees can edit only their own self-assessment
- Employees cannot edit the official evaluation on their own appraisal
- Managers review only appraisals they are assigned to review
- HR/admin has oversight and workflow control, not default authorship of review content
- Employees can acknowledge their own published appraisal

## User Flows

### Employee

Open:

- `/app/performance`

What the employee can do:

- View their appraisal queue
- Open their appraisal detail
- Fill rating and text responses for self-assessment
- Save draft
- Submit self-review
- Acknowledge a published appraisal

What the employee cannot do:

- Submit manager review
- Publish appraisal
- Edit official review content on their own record

### Manager

Open:

- `/app/manager/performance`

What the manager can do:

- View assigned team reviews
- Open a direct report's appraisal
- Complete the official review section
- Submit the manager review

What the manager cannot do:

- Review their own appraisal as the official reviewer
- Publish appraisals unless they also have admin workflow authority on other records

### Admin / HR

Open:

- `/app/hr/performance`
- `/app/hr/performance/appraisals/:id`

What admin/HR can do:

- View tenant-wide performance oversight pages
- Open appraisal detail in admin scope
- Publish completed appraisals
- Manage cycles, templates, and workflow oversight

What admin/HR should not do by default:

- Author the manager review narrative or score for ordinary appraisals

## Local Live Verification

### Prerequisites

- Python virtual environment exists at `.venv`
- Frontend dependencies are installed
- Microsoft Edge is installed at:
  - `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`

### Build Frontend

```powershell
npm.cmd --prefix frontend run build
```

### Run Live E2E

Preferred command:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\run_live_e2e.ps1
```

Equivalent npm wrapper:

```powershell
npm.cmd --prefix frontend run test:e2e:live
```

### What the Script Does

`scripts/run_live_e2e.ps1` performs the following:

1. Sets `USE_SQLITE=True`
2. Runs migrations
3. Seeds deterministic demo data with `seed_demo_e2e`
4. Starts Django on `127.0.0.1:8000`
5. Serves the built frontend from `frontend/dist` on `127.0.0.1:3000`
6. Launches Microsoft Edge with remote debugging on port `9222`
7. Connects Playwright to Edge over CDP
8. Executes the full employee -> manager -> admin -> employee appraisal lifecycle

### Artifacts

Artifacts are written to:

- `output/playwright/performance-live-success.png`
- `output/playwright/performance-live-failure.png`

Temporary process logs are written to the repo root during the run:

- `tmp-live-backend.out.log`
- `tmp-live-backend.err.log`
- `tmp-live-frontend.out.log`
- `tmp-live-frontend.err.log`
- `tmp-live-browser.out.log`
- `tmp-live-browser.err.log`

## Troubleshooting

### Port Already In Use

The live script will fail fast if any of these ports are already occupied:

- `8000`
- `3000`
- `9222`

Stop the existing processes before rerunning the script.

### Frontend Build Missing

If `frontend/dist/index.html` does not exist, rebuild first:

```powershell
npm.cmd --prefix frontend run build
```

### Demo Data Drift

If the local environment gets into a strange appraisal state, rerun:

Set `AQUAERP_DEMO_PASSWORD` to the same local secret first, then run:

```powershell
python manage.py seed_demo_e2e
```

or rerun the live E2E script with the same `AQUAERP_DEMO_PASSWORD` set; it seeds automatically.

## Implementation Notes

The verified flow depends on these architectural rules:

- manager review ownership comes from reviewer assignments, not the live org chart alone
- appraisal detail must render correctly when Django decimal values arrive as strings
- employee and manager list screens should not depend on HR-only cycle endpoints
- the subject can edit only self-assessment content
