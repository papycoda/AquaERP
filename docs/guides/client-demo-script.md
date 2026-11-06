# AquaERP Guided Client Demo Script

This script is for a guided client demo, not an unguided production handoff.
Use seeded backend demo data and keep frontend performance mocks disabled.

## Demo Setup

1. Deploy the Django API with Postgres and run migrations.
2. Set the hosted API environment with `DEBUG=False`, a long `SECRET_KEY`, the Sites frontend origin in `CORS_ALLOWED_ORIGINS` and `CSRF_TRUSTED_ORIGINS`, and secure cross-site auth cookie settings.
3. Set `AQUAERP_DEMO_PASSWORD` to a unique secret of at least 16 characters in the local or hosted environment, then run `python manage.py seed_demo_e2e` once. Do not commit or print the secret, and do not run the seed command on every server start.
4. Build the frontend with `VITE_API_BASE_URL` pointed at the hosted API and `VITE_ENABLE_PERFORMANCE_MOCKS=false`.
5. Host the built frontend on ChatGPT Sites.

## Demo Accounts

- Employee: `employee@demo.aquaerp.local`
- Manager: `manager@demo.aquaerp.local`
- Admin: `admin@demo.aquaerp.local`

All three accounts use the secret supplied through `AQUAERP_DEMO_PASSWORD` when seeding.

## Guided Walkthrough

### Employee

1. Sign in as the employee.
2. Open Dashboard to show the employee home state.
3. Open Clock and demonstrate clock-in readiness or current attendance state.
4. Open Timesheet and show weekly time accounting.
5. Open Leave and show balances plus request creation.
6. Open My Reviews and show the assigned appraisal.

### Manager

1. Sign in as the manager.
2. Open Manager to show the team operations summary.
3. Open Team Performance and show assigned review work.
4. Open the relevant appraisal and show manager review submission readiness.
5. Open Work Setup only if the conversation is about clients, sites, or assignments.

### Admin / HR

1. Sign in as the admin.
2. Open HR Admin to show people operations scope.
3. Open User Approvals to show controlled employee provisioning.
4. Open Weekly Report to show the operational reporting path.
5. Open Review Periods to show HR performance oversight.

## Avoid In The Client Demo

- Do not navigate to HR Settings, HR Reports, Leave Policies, or Work Projects.
- Do not enable `VITE_ENABLE_PERFORMANCE_MOCKS`.
- Do not use browser console localStorage mock toggles.
- Do not present the Sites frontend without a working hosted Django API.
