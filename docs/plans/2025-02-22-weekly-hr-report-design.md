# Weekly HR Report Design

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:writing-plans to create implementation plan after this design.

**Goal:** Create a Weekly HR Report feature that auto-populates most data from existing systems, allows manual entry for gaps, and exports to multiple formats.

**Audience:** HR personnel (Laurie) who generates and shares weekly HR reports with stakeholders.

**Architecture:** Client-side composition from existing queries + minimal new endpoints for manual entry data only.

**Tech Stack:** React, React Query, TypeScript, existing API patterns

---

## Overview

Laurie (HR Admin) needs to generate a weekly report covering:
- Staff recruitment and induction status
- Staff exit and offboarding status
- Attendance (hybrid vs onsite)
- Leave records
- Headcount changes
- Birthdays
- Pending leave requests
- Flight bookings

**Current state:** We have ~20% of the required data (attendance, leave, headcount). Missing: recruitment/onboarding tracking, exit/offboarding, birthdays, flights.

**Approach:** Auto-populate from existing data where possible, add minimal new data entry points, generate reports client-side.

---

## Data Model Changes

### User Type Addition

```typescript
export interface User {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  full_name?: string;
  birth_date?: string | null;  // NEW - nullable
  is_active: boolean;
}
```

### EmployeeProfile Additions

```typescript
export interface EmployeeProfile {
  // ... existing fields ...
  onboarding_status?: OnboardingStatus;  // NEW - default: PENDING
  exit_date?: string | null;             // NEW
  exit_reason?: ExitReason | null;       // NEW
  property_retrieved?: boolean | null;   // NEW
  property_notes?: string | null;        // NEW
}
```

### New Types

```typescript
export interface WeeklyFlight {
  id?: string;
  week_start: string;
  employee_id: string;
  employee_name: string;
  destination: string;
  cost: number;
}

export type OnboardingStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETE';

export type ExitReason =
  | 'RESIGNATION'
  | 'TERMINATION'
  | 'CONTRACT_END'
  | 'RETIREMENT'
  | 'REDUNDANCY'
  | 'DEATH'
  | 'OTHER';
```

### HR Constants

New file: `frontend/src/constants/hr.ts`

```typescript
export const ONBOARDING_STATUSES = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'COMPLETE', label: 'Complete' }
] as const;

export const EXIT_REASONS = [
  { value: 'RESIGNATION', label: 'Resignation' },
  { value: 'TERMINATION', label: 'Termination' },
  { value: 'CONTRACT_END', label: 'Contract End' },
  { value: 'RETIREMENT', label: 'Retirement' },
  { value: 'REDUNDANCY', label: 'Redundancy' },
  { value: 'DEATH', label: 'Death' },
  { value: 'OTHER', label: 'Other' }
] as const;
```

---

## Page Structure

**Route:** `/app/hr/weekly-report?week=2025-W08`

**Navigation:**
- URL uses ISO week format (2025-W08)
- Default to current week if no param
- Week navigation updates URL (browser back/forward works)

**Layout:**
```
┌─────────────────────────────────────────────────────┐
│ Weekly HR Report          ← This Week | Next → [Generate ▼] │
├─────────────────────────────────────────────────────┤
│                                                      │
│ ┌─────────────────────────────────────────────────┐ │
│ │ Headcount Summary                    47 Total   │ │
│ │ • New hires: 2    • Exits: 1                   │ │
│ └─────────────────────────────────────────────────┘ │
│                                                      │
│ ┌─────────────────────────────────────────────────┐ │
│ │ Attendance Breakdown                             │ │
│ │ On-site: 32    Hybrid: 15                       │ │
│ └─────────────────────────────────────────────────┘ │
│                                                      │
│ ┌─────────────────────────────────────────────────┐ │
│ │ Leave Summary                                    │ │
│ │ Annual: 5   Sick: 2   Pending: 3                │ │
│ └─────────────────────────────────────────────────┘ │
│                                                      │
│ ┌─────────────────────────────────────────────────┐ │
│ │ Upcoming Birthdays                               │ │
│ │ John Doe (Feb 25), Jane Smith (Feb 26)          │ │
│ └─────────────────────────────────────────────────┘ │
│                                                      │
│ ┌─────────────────────────────────────────────────┐ │
│ │ New Hires This Week               [Add Flight]   │ │
│ │ ┌─────────────────────────────────────────────┐ │ │
│ │ │ Name       │ Start Date │ Onboarding Status│ │ │
│ │ │ John Doe   │ 2025-02-17 │ In Progress       │ │ │
│ │ │ Jane Smith │ 2025-02-19 │ Pending           │ │ │
│ │ └─────────────────────────────────────────────┘ │ │
│ └─────────────────────────────────────────────────┘ │
│                                                      │
│ ┌─────────────────────────────────────────────────┐ │
│ │ Exits This Week                                  │ │
│ │ Bob Johnson - Resignation - Property: No         │ │
│ └─────────────────────────────────────────────────┘ │
│                                                      │
│ ┌─────────────────────────────────────────────────┐ │
│ │ Flight Bookings                    [Add Flight]  │ │
│ │ ┌─────────────────────────────────────────────┐ │ │
│ │ │ Employee    │ Destination │ Cost    │ Action│ │ │
│ │ │ John Doe    │ Lagos       │ ₦450,000│ 🗑   │ │ │
│ │ │ Jane Smith  │ Abuja       │ ₦320,000│ 🗑   │ │ │
│ │ │ [Select...] │ [Enter...]  │ ₦0      │      │ │ │
│ │ ├─────────────────────────────────────────────┤ │ │
│ │ │                    [Save Changes]           │ │ │
│ │ └─────────────────────────────────────────────┘ │ │
│ └─────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────┘
```

---

## Component Structure

**New file:** `frontend/src/pages/hr/HRWeeklyReportPage.tsx`

```
HRWeeklyReportPage
├── WeekHeader (date range, navigation, generate dropdown)
├── HeadcountCard (total, new hires badge, exits badge)
├── AttendanceCard (hybrid vs onsite breakdown)
├── LeaveCard (summary by type, pending count)
├── BirthdaysCard (upcoming 7 days)
├── NewHiresCard (table of this week's hires)
├── ExitsCard (table of this week's exits)
└── FlightsCard (editable table with add/remove)
```

**Sub-components:**
- `FlightsCard` - Inline editable table, auto-saves, validation
- `OffboardModal` - Offboard employee action (reused from HRPeoplePage)

---

## API Endpoints

### Weekly Flights

```
GET    /hr/flights/?week_start=2025-02-17
       → Returns { week_start, flights: WeeklyFlight[] }

POST   /hr/flights/bulk/
       Body: { week_start, flights: WeeklyFlight[] }
       → Creates/updates flights for week

DELETE /hr/flights/{id}/
       → Deletes specific flight entry
```

### Offboard Employee

```
POST   /hr/people/{id}/offboard/
Body: {
  exit_date: string,
  exit_reason: ExitReason,
  exit_reason_other?: string,  // required if reason=OTHER
  property_retrieved: boolean,
  property_notes?: string
}
→ Returns updated EmployeeProfile (is_active=false, exit details set)
```

### User Profile Updates

```
PATCH  /users/{id}/
Body: { birth_date?: string | null }
→ Adds/updates birth_date

PATCH  /hr/people/{id}/
Body: { onboarding_status?: OnboardingStatus }
→ Updates onboarding status
```

---

## React Query Hooks

**Add to `frontend/src/hooks/queries.ts`:**

```typescript
// Weekly Flights
export function useWeeklyFlights(weekStart: string) {
  return useQuery({
    queryKey: queryKeys.hrWeeklyFlights(weekStart),
    queryFn: () => opsApi.hr.getWeeklyFlights(weekStart),
    enabled: !!weekStart,
    staleTime: 5 * 60 * 1000
  });
}

export function useSaveWeeklyFlights() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: { week_start: string; flights: WeeklyFlight[] }) =>
      opsApi.hr.saveWeeklyFlights(payload),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.hrWeeklyFlights(variables.week_start) });
    }
  });
}

export function useDeleteFlight() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (flightId: string) => opsApi.hr.deleteFlight(flightId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr', 'weekly-flights'] });
    }
  });
}

// Offboard Employee
export function useOffboardEmployee() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ employeeId, payload }: {
      employeeId: string;
      payload: {
        exit_date: string;
        exit_reason: string;
        exit_reason_other?: string;
        property_retrieved: boolean;
        property_notes?: string;
      }
    }) => opsApi.hr.offboardEmployee(employeeId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr', 'people'] });
      queryClient.invalidateQueries({ queryKey: ['hr', 'staff-directory'] });
    }
  });
}
```

**Query keys (`frontend/src/api/query-keys.ts`):**
```typescript
hrWeeklyFlights: (weekStart: string) => ['hr', 'weekly-flights', weekStart] as const,
```

---

## Offboard Employee Flow

**Location:** `HRPeoplePage.tsx` - Staff Directory

**Trigger:** Three-dot menu on employee row → "Offboard..."

**Modal:**
```
┌─────────────────────────────────────────────┐
│ Offboard Employee                           │
├─────────────────────────────────────────────┤
│                                             │
│ John Doe (john@example.com)                 │
│                                             │
│ ─────────────────────────────────────────── │
│                                             │
│ Exit Date                      │ Exit Reason│
│ ┌─────────────────────┐       │ ┌─────────┐│
│ │ 2025-02-21          │       │ │Resign. ▼││
│ └─────────────────────┘       │ └─────────┘│
│                               │            │
│ Property Retrieved?           │            │
│   ○ Yes  ● No                 │            │
│                               │            │
│ ┌─────────────────────────────────────────┐│
│ │ Notes: Laptop returned, badge pending.  ││
│ └─────────────────────────────────────────┘│
│                                             │
│ If "Other" selected:                         │
│ Reason (required):                           │
│ ┌─────────────────────────────────────────┐ │
│ │ Enter explanation...                    │ │
│ └─────────────────────────────────────────┘ │
│                                             │
│ [Cancel]                           [Confirm]│
└─────────────────────────────────────────────┘
```

**Validation:**
- Exit date required
- Exit reason required
- If reason = "OTHER", exit_reason_other is mandatory
- Property retrieved selection required

---

## Generate & Export

**Generate dropdown options:**
```
┌─────────────────────────────────────────┐
│ 🖨️ Print / Save as PDF                  │
│ ✉️ Open in Email Client                 │
│ 📋 Copy to Clipboard                    │
└─────────────────────────────────────────┘
```

**Implementation:**

| Option | Implementation |
|--------|----------------|
| **Print/PDF** | Print stylesheet → `window.print()` → user saves as PDF |
| **Email** | `mailto:` link with pre-formatted body in email client |
| **Clipboard** | Navigator clipboard API → formatted markdown |

**Print stylesheet:**
```css
@media print {
  .no-print { display: none; }
  body { font-size: 12pt; }
  .card { page-break-inside: avoid; border: none; }
  button, .no-print { display: none; }
}
```

**Clipboard format (markdown):**
```markdown
# Weekly HR Report - Feb 17-23, 2026

## Headcount
- Total: 47
- New Hires: 2
- Exits: 1

## Attendance
- On-site: 32
- Hybrid: 15

## Leave Summary
- Annual: 5
- Sick: 2
- Pending: 3

## Upcoming Birthdays
- John Doe (Feb 25)
- Jane Smith (Feb 26)

## New Hires
- John Doe - Started Feb 17 - Onboarding: In Progress
- Jane Smith - Started Feb 19 - Onboarding: Pending

## Exits
- Bob Johnson - Resignation - Feb 20 - Property Retrieved: No

## Flight Bookings
- John Doe → Lagos - ₦450,000
- Jane Smith → Abuja - ₦320,000
```

**Deferred to Phase 2 (backend work):**
- Backend-generated PDFs
- Server-sent emails with attachments
- Token-based shareable links

---

## Access Control

| Role | View Report | Generate/Export |
|------|-------------|-----------------|
| `ADMIN` (HR) | ✅ All data | ✅ Full access |
| `MANAGER` | ⏳ Team data only (deferred) | ❌ No access |
| `EMPLOYEE` | ❌ No access | ❌ No access |

**Implementation:** Use existing `HRRoute` guard (requires `role === 'ADMIN'`).

---

## Week Utilities

**Add to `frontend/src/utils/date.ts`:**

```typescript
export function getWeekRange(date: Date): { start: string; end: string } {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1); // Monday
  const monday = new Date(d.setDate(diff));
  const sunday = new Date(monday);
  sunday.setDate(sunday.getDate() + 6);

  return {
    start: formatIsoDate(monday),
    end: formatIsoDate(sunday)
  };
}

export function getWeekParam(weekStart: string): string {
  // Convert week start to ISO week format: 2025-02-17 → 2025-W08
  const date = new Date(weekStart);
  const year = date.getFullYear();
  const week = getISOWeek(date);
  return `${year}-W${week.toString().padStart(2, '0')}`;
}

export function getWeekFromParam(param: string | null): { start: string; end: string } {
  if (!param) {
    return getWeekRange(new Date());
  }

  const [, year, week] = param.match(/(\d{4})-W(\d{2})/) || [];
  if (year && week) {
    return getWeekRangeFromISO(parseInt(year), parseInt(week));
  }

  return getWeekRange(new Date());
}

function getWeekRangeFromISO(year: number, week: number): { start: string; end: string } {
  const jan4 = new Date(year, 0, 4);
  const jan4Day = jan4.getDay() || 7;
  const weekStart = new Date(jan4);
  weekStart.setDate(jan4.getDate() - jan4Day + 1 + (week - 1) * 7);

  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 6);

  return {
    start: formatIsoDate(weekStart),
    end: formatIsoDate(weekEnd)
  };
}
```

---

## Navigation Updates

**Add to `App.tsx`:**
```tsx
const HRWeeklyReportPageLazy = lazy(() => import('./pages/hr/HRWeeklyReportPage'));

<Route path="/app/hr/weekly-report" element={<HRWeeklyReportPageLazy />} />
```

**Add to `AppShell.tsx` navigation:**
```tsx
{to: '/app/hr', label: 'HR Admin', icon: Icons.hr, requiresRole: 'ADMIN'},
{to: '/app/hr/dashboard', label: 'Dashboard', icon: Icons.dashboard, requiresRole: 'ADMIN'},
{to: '/app/hr/people', label: 'People', icon: Icons.people, requiresRole: 'ADMIN'},
{to: '/app/hr/approvals', label: 'User Approvals', icon: Icons.user, requiresRole: 'ADMIN'},
{to: '/app/hr/work/assignments', label: 'Assignments', icon: Icons.assignment, requiresRole: 'ADMIN'},
{to: '/app/hr/work/clients', label: 'Work Setup', icon: Icons.briefcase, requiresRole: 'ADMIN'},
{to: '/app/hr/leave', label: 'Leave', icon: Icons.calendar, requiresRole: 'ADMIN'},
{to: '/app/hr/holidays', label: 'Holidays', icon: Icons.calendar, requiresRole: 'ADMIN'},
{to: '/app/hr/weekly-report', label: 'Weekly Report', icon: Icons.fileText, requiresRole: 'ADMIN'},
```

**Add to `HRDashboardPage.tsx`:**
```tsx
<Card title="Quick Actions" className="grid grid-cols-2 gap-3">
  <Link to="/app/hr/approvals">
    <Button variant="secondary">Create New User</Button>
  </Link>
  <Link to="/app/hr/weekly-report">
    <Button variant="secondary">Weekly Report</Button>
  </Link>
</Card>
```

---

## Implementation Checklist

### Phase 1 - MVP

**Backend (Django):**
- [ ] Add `birth_date` field to User model (nullable)
- [ ] Add onboarding/exit fields to EmployeeProfile
- [ ] Create WeeklyFlight model
- [ ] Create `/hr/flights/` endpoints (GET, POST bulk, DELETE)
- [ ] Create `/hr/people/{id}/offboard/` endpoint
- [ ] Add exit reasons to choices/constants

**Frontend:**
- [ ] Create `constants/hr.ts` with exit reasons and onboarding statuses
- [ ] Update `types/index.ts` with new types
- [ ] Create `HRWeeklyReportPage.tsx` with all sections
- [ ] Create `FlightsCard.tsx` component
- [ ] Create `OffboardModal.tsx` component
- [ ] Add API functions to `ops.ts`
- [ ] Add query keys to `query-keys.ts`
- [ ] Add React Query hooks to `queries.ts`
- [ ] Update `HRPeoplePage.tsx` with offboard action
- [ ] Add route to `App.tsx`
- [ ] Add nav item to `AppShell.tsx`
- [ ] Add shortcut to `HRDashboardPage.tsx`
- [ ] Add week utilities to `date.ts`
- [ ] Add print stylesheet

### Phase 2 - Future Enhancements

**Deferred:**
- Training tracking module
- Incident logging module
- Survey management module
- Team challenges section
- Backend-generated PDFs
- Server-sent emails
- Token-based shareable links
- Manager access (team-filtered view)

---

## Notes

- **New hires** are detected from users created within the week (via existing User Approvals flow)
- **Exits** are detected from `exit_date` within the week (via new Offboard action)
- **Birthdays** calculated from `birth_date` field falling within next 7 days
- **Attendance** pulled from existing `AttendanceEvent` records
- **Leave** pulled from existing `LeaveRequest` records
- **Headcount** = count of active `EmployeeProfile`s
- **Flights** are the only manual entry data point
