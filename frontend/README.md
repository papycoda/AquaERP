# AquaERP Frontend

A React + TypeScript mobile-first web application for workforce operations management. Built with Vite, TanStack Query, and Tailwind CSS.

## Features

- **Role-based Access**: Employee and Manager experiences (Admin handled via Django Admin)
- **Attendance Tracking**: Clock in/out with GPS capture and device ID tracking
- **Offline Queue**: Automatically queues failed attendance events when offline, syncs when back online
- **Work Logs**: Daily/weekly work logging with project and task tracking
- **Timesheets**: Submit weekly timesheets for manager approval
- **Leave Management**: Request leave and view balances
- **Manager Dashboard**: Review and approve timesheets, leave requests, and resolve exceptions

## Tech Stack

- React 18 + TypeScript
- Vite (build tool)
- Tailwind CSS
- React Router v7
- TanStack Query (React Query)
- Axios
- Zod (form validation)
- PWA-ready with vite-plugin-pwa

## Environment Setup

1. Copy the environment template:
   ```bash
   cp .env.example .env
   ```

2. Configure your API base URL in `.env`:
   ```env
   VITE_API_BASE_URL=http://localhost:8000/api
   ```

## Installation & Run

```bash
# Install dependencies
npm install

# Run development server
npm run dev

# Type check
npm run type-check

# Build for production
npm run build

# Preview production build
npm run preview
```

The dev server runs on http://localhost:3000

## Device ID

On first load, the app generates a stable UUID v4 as the device ID and persists it in localStorage (`aquaerp_device_id`). This ID is sent with every attendance event for device tracking and anomaly detection.

To view/reset: `localStorage.getItem('aquaerp_device_id')` / `localStorage.removeItem('aquaerp_device_id')`

## Offline Queue

When an attendance event POST fails (network error, server down):
- Event is queued in `localStorage` under `queued_attendance_events`
- A persistent badge shows "Queued events: N"
- On browser going online or app regaining focus, queued events are flushed sequentially
- Transient failures are retried up to a max retry limit
- Poison events (client errors or max retries reached) are moved to `failed_attendance_events`
- Failed events can be viewed and discarded

## Routes

### Public
- `/login` - Login page (email + password)

### Employee (after login)
- `/app/dashboard` - Employee dashboard with today's status
- `/app/clock` - Clock in/out, break start/end
- `/app/worklog` - Weekly work log entries
- `/app/timesheet` - Current week timesheet
- `/app/leave` - Leave balances and requests

### Manager (role-gated)
- `/app/manager` - Manager dashboard
- `/app/manager/timesheets` - Review and approve timesheets
- `/app/manager/exceptions` - Resolve flagged exceptions
- `/app/manager/leave` - Review leave requests
- `/app/manager/team` - Team status overview

## Project Structure

```
src/
├── api/              # Axios client and query keys
│   ├── client.ts
│   ├── index.ts
│   └── query-keys.ts
├── components/
│   ├── common/       # Reusable UI components
│   │   ├── AppShell.tsx
│   │   ├── Button.tsx
│   │   ├── Input.tsx
│   │   ├── Card.tsx
│   │   ├── Modal.tsx
│   │   ├── Toast.tsx
│   │   ├── Skeleton.tsx
│   │   └── Badge.tsx
│   ├── employee/     # Employee-specific components
│   └── manager/      # Manager-specific components
├── hooks/             # Custom React hooks
│   ├── queries.ts     # TanStack Query hooks
│   ├── useDeviceId.ts
│   ├── useGeolocation.ts
│   ├── useOfflineQueue.ts
│   └── useWeekPicker.ts
├── pages/
│   ├── LoginPage.tsx
│   ├── employee/      # Employee pages
│   │   ├── DashboardPage.tsx
│   │   ├── ClockPage.tsx
│   │   ├── WorklogPage.tsx
│   │   ├── TimesheetPage.tsx
│   │   └── LeavePage.tsx
│   └── manager/       # Manager pages
│       ├── ManagerDashboardPage.tsx
│       ├── ManagerTimesheetsPage.tsx
│       ├── ManagerExceptionsPage.tsx
│       ├── ManagerLeavePage.tsx
│       └── ManagerTeamPage.tsx
├── routes/            # Route guards
│   ├── ProtectedRoute.tsx
│   └── ManagerRoute.tsx
├── utils/             # Utility functions
│   ├── auth.ts
│   ├── deviceId.ts
│   ├── geolocation.ts
│   ├── offlineQueue.ts
│   ├── format.ts
│   └── exceptionCodes.ts
├── types/             # TypeScript definitions
│   └── index.ts
├── App.tsx
├── main.tsx
└── index.css
```

## Exception Codes

| Code | Label | Description |
|------|-------|-------------|
| GPS_MISSING | GPS Missing | No location data provided |
| GPS_POOR_ACCURACY | Poor GPS Accuracy | Location accuracy too low |
| DEVICE_CHANGED | Device Changed | Different device ID from previous |
| OVERLAPPING_SESSION | Overlapping Session | Clock events overlap in time |
| OUTSIDE_GEOFENCE | Outside Geofence | Location outside assigned site |
| MISSING_CLOCK_OUT | Missing Clock Out | Clock in without matching clock out |
| WORKLOG_GT_ATTENDANCE | Worklog Exceeds Attendance | Worklog minutes > attendance minutes |
| OUT_WITHOUT_IN | Clock Out Without In | Clock out without prior clock in |
| BREAK_END_WITHOUT_START | Break End Without Start | Break end without prior break start |
| OFFLINE_SYNC_BURST | Offline Sync Burst | Too many events synced at once |

## License

Part of AquaERP project.
