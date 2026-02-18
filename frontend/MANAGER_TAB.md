# Manager Tab (Frontend)

## What It Is
The **Manager** tab is the manager-facing area of the AquaERP frontend. It is intended for users who manage other employees (or admins acting as managers) to review and act on their team's submissions.

## Who Sees It
The tab is shown only when the logged-in user's stored role is `MANAGER` or `ADMIN`.

Access is enforced in two places:
- Navigation visibility in `frontend/src/components/common/AppShell.tsx`
- Route guard in `frontend/src/routes/ManagerRoute.tsx` (redirects non-managers to `/app/dashboard`)

## Routes Under The Manager Tab
All manager routes live under `/app/manager*` in `frontend/src/App.tsx`.

- `/app/manager`
  - Manager dashboard (high-level counts + shortcuts)
- `/app/manager/timesheets`
  - Review submitted timesheets for direct reports
- `/app/manager/leave`
  - Review leave requests (team view for managers)
- `/app/manager/exceptions`
  - Review and resolve flagged exceptions
- `/app/manager/team`
  - Placeholder page (requires a dedicated backend endpoint)

## What Each Screen Does (And What It Calls)

### 1) Manager Dashboard (`/app/manager`)
File: `frontend/src/pages/manager/ManagerDashboardPage.tsx`

Shows:
- Pending submitted timesheets count
- Pending leave requests count
- Open exceptions count
- "Recent Exceptions" list

Calls:
- `GET /api/timesheets/submitted/`
- `GET /api/leave/requests/`
- `GET /api/exceptions/?status=OPEN`

### 2) Timesheets (`/app/manager/timesheets`)
File: `frontend/src/pages/manager/ManagerTimesheetsPage.tsx`

Features:
- Week picker (filter list by week start)
- Approve/reject individual timesheets
- Bulk approve clean timesheets for a week

Calls:
- `GET /api/timesheets/submitted/?week_start=YYYY-MM-DD` (optional)
- `POST /api/timesheets/<id>/approve/`
- `POST /api/timesheets/<id>/reject/` with `{ "rejection_reason": "..." }`
- `POST /api/timesheets/bulk-approve/` with `{ "week_start": "YYYY-MM-DD" }` (optional)

### 3) Leave (`/app/manager/leave`)
File: `frontend/src/pages/manager/ManagerLeavePage.tsx`

Features:
- Lists pending leave requests (for direct reports)
- Approve/reject requests with a reason

Calls:
- `GET /api/leave/requests/`
- `POST /api/leave/requests/<id>/approve/`
- `POST /api/leave/requests/<id>/reject/` with `{ "rejection_reason": "..." }`

### 4) Exceptions (`/app/manager/exceptions`)
File: `frontend/src/pages/manager/ManagerExceptionsPage.tsx`

Features:
- Lists open exceptions for the manager's team
- Filters by severity and exception code
- Resolve exception with an optional note

Calls:
- `GET /api/exceptions/?status=OPEN`
- `POST /api/exceptions/<id>/resolve/` with `{ "note": "..." }`

### 5) Team (`/app/manager/team`)
File: `frontend/src/pages/manager/ManagerTeamPage.tsx`

Current state:
- UI placeholder only
- No backend endpoint is wired yet

## Backend Data Requirements (So The Tab Shows Data)
For a manager to actually see team items:
- The manager's `EmployeeProfile.role` must be `MANAGER` (or `ADMIN`)
- Direct reports must have `employee_profile.manager` pointing to that manager profile
- Timesheets must be in `SUBMITTED` status to appear in the manager list
- Exceptions must be `OPEN` to appear in the default view

