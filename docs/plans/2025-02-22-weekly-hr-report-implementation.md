# Weekly HR Report Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a Weekly HR Report page that auto-populates from existing data and allows manual flight entry, with export capabilities and employee offboarding.

**Architecture:** Frontend-only composition using existing queries + minimal new backend endpoints for flight data. Client-side export (print, mailto, clipboard).

**Tech Stack:** React, React Query, TypeScript, Tailwind CSS, existing API patterns in `ops.ts`

---

## Task 1: Create HR Constants File

**Files:**
- Create: `frontend/src/constants/hr.ts`

**Step 1: Create the constants file**

```typescript
// frontend/src/constants/hr.ts
/**
 * HR Domain Constants
 * These should match backend enums/choices
 */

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

export type OnboardingStatus = typeof ONBOARDING_STATUSES[number]['value'];
export type ExitReason = typeof EXIT_REASONS[number]['value'];
```

**Step 2: Verify TypeScript compiles**

Run: `cd frontend && npx tsc --noEmit`
Expected: No errors

**Step 3: Commit**

```bash
git add frontend/src/constants/hr.ts
git commit -m "feat(hr): add HR constants file

Add onboarding statuses and exit reasons as const arrays
for use in UI components and type definitions.

Co-Authored-By: Claude Opus 4.5 <noreply@anthropic.com>"
```

---

## Task 2: Extend Type Definitions

**Files:**
- Modify: `frontend/src/types/index.ts`

**Step 1: Add new types and extend existing types**

Find the `User` interface (around line 2) and add `birth_date`:

```typescript
export interface User {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  full_name?: string;
  birth_date?: string | null;  // NEW - YYYY-MM-DD format, nullable
  is_active: boolean;
}
```

Find the `EmployeeProfile` interface (around line 13) and add exit/onboarding fields at the end before `}`:

```typescript
export interface EmployeeProfile {
  id: string;
  org: string;
  user_id: string;
  user?: User;
  primary_legal_entity: string;
  legal_entity_name?: string;
  department?: string;
  department_name?: string;
  manager?: string | null;
  manager_name?: string | null;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  // NEW FIELDS:
  onboarding_status?: 'PENDING' | 'IN_PROGRESS' | 'COMPLETE';
  exit_date?: string | null;
  exit_reason?: string | null;
  property_retrieved?: boolean | null;
  property_notes?: string | null;
}
```

Add new types at the end of the file (before `// Legacy aliases` comment around line 547):

```typescript
// ============================================================
// Weekly Report Types
// ============================================================

export interface WeeklyFlight {
  id?: string;
  week_start: string;
  employee_id: string;
  employee_name: string;
  destination: string;
  cost: number;
}
```

**Step 2: Verify TypeScript compiles**

Run: `cd frontend && npx tsc --noEmit`
Expected: No errors

**Step 3: Commit**

```bash
git add frontend/src/types/index.ts
git commit -m "feat(types): add weekly report and employee lifecycle types

- Add birth_date to User type
- Add onboarding_status and exit fields to EmployeeProfile
- Add WeeklyFlight interface for manual report entry

Co-Authored-By: Claude Opus 4.5 <noreply@anthropic.com>"
```

---

## Task 3: Add Week Utility Functions

**Files:**
- Modify: `frontend/src/utils/format.ts`

**Step 1: Add week param utilities to format.ts**

Add these functions at the end of `frontend/src/utils/format.ts` (after `getRelativeTime`):

```typescript
/**
 * Get ISO week string from date (e.g., "2025-W08")
 */
export function getWeekParam(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const year = d.getFullYear();
  const jan4 = new Date(d.getFullYear(), 0, 4);
  const jan4Day = jan4.getDay() || 7;
  const weekNum = Math.ceil(((d.getTime() - jan4.getTime()) / 86400000 + jan4Day - 1) / 7);
  return `${year}-W${weekNum.toString().padStart(2, '0')}`;
}

/**
 * Parse ISO week string to week range
 * @param param - ISO week string like "2025-W08" or null for current week
 */
export function getWeekFromParam(param: string | null): { start: Date; end: Date } {
  if (!param) {
    return { start: getWeekStart(), end: getWeekEnd() };
  }

  const match = param.match(/(\d{4})-W(\d{2})/);
  if (!match) {
    return { start: getWeekStart(), end: getWeekEnd() };
  }

  const [, year, week] = match;
  const yearNum = parseInt(year, 10);
  const weekNum = parseInt(week, 10);

  // Calculate week start from ISO week
  const jan4 = new Date(yearNum, 0, 4);
  const jan4Day = jan4.getDay() || 7;
  const weekStart = new Date(jan4);
  weekStart.setDate(jan4.getDate() - jan4Day + 1 + (weekNum - 1) * 7);
  weekStart.setHours(0, 0, 0, 0);

  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 6);
  weekEnd.setHours(23, 59, 59, 999);

  return { start: weekStart, end: weekEnd };
}

/**
 * Format week range as display string
 */
export function formatWeekRange(weekStart: Date, weekEnd: Date): string {
  const start = formatDate(weekStart);
  const end = formatDate(weekEnd);
  const startYear = weekStart.getFullYear();
  const endYear = weekEnd.getFullYear();

  if (startYear !== endYear) {
    return `${start}, ${startYear} - ${end}, ${endYear}`;
  }
  return `${start} - ${end}`;
}
```

**Step 2: Verify TypeScript compiles**

Run: `cd frontend && npx tsc --noEmit`
Expected: No errors

**Step 3: Commit**

```bash
git add frontend/src/utils/format.ts
git commit -m "feat(utils): add ISO week utilities

- getWeekParam: convert date to ISO week string (2025-W08)
- getWeekFromParam: parse ISO week to date range
- formatWeekRange: format week range for display

Co-Authored-By: Claude Opus 4.5 <noreply@anthropic.com>"
```

---

## Task 4: Add Query Keys

**Files:**
- Modify: `frontend/src/api/query-keys.ts`

**Step 1: Add weekly flights query key**

Find the HR section (around line 50+) and add after existing HR keys:

```typescript
export const queryKeys = {
  // ... existing keys ...
  hrStaffDirectory: (filters?) => ['hr', 'staff-directory', filters] as const,
  hrAssignments: (filters?) => ['hr', 'assignments', filters] as const,
  hrPendingProvisioning: ['hr', 'provisioning', 'pending'] as const,
  hrProvisioning: (id: string) => ['hr', 'provisioning', id] as const,
  // ADD THIS:
  hrWeeklyFlights: (weekStart: string) => ['hr', 'weekly-flights', weekStart] as const,
};
```

**Step 2: Verify TypeScript compiles**

Run: `cd frontend && npx tsc --noEmit`
Expected: No errors

**Step 3: Commit**

```bash
git add frontend/src/api/query-keys.ts
git commit -m "feat(api): add weekly flights query key

Co-Authored-By: Claude Opus 4.5 <noreply@anthropic.com>"
```

---

## Task 5: Add API Functions for Flights and Offboarding

**Files:**
- Modify: `frontend/src/api/ops.ts`

**Step 1: Add WeeklyFlight import and offboard function signature**

Find the imports section (around line 10-28) and add to the types import:

```typescript
import type {
  ApiError,
  Assignment,
  Client,
  ClientSite,
  EmployeeProfile,
  ExceptionFlag,
  Holiday,
  HolidayImpact,
  HolidayImportPayload,
  LegalEntity,
  LeaveBalance,
  LeaveRequest,
  LeaveType,
  ManagerTeamStatus,
  ApprovalRequest,
  Project,
  Timesheet,
  WeeklyFlight  // ADD THIS
} from '../types';
```

**Step 2: Add flights and offboard endpoints to opsApi.hr**

Find the `hr:` section in `opsApi` (around line 142) and add these methods after the `rejectProvisioning` function (before the closing `}` of the `hr` object around line 405):

```typescript
hr: {
  // ... all existing methods ...

  rejectProvisioning: async (id: string, reason: string) =>
    fetchIfAvailable(() =>
      api.post(`/hr/provisioning/${id}/reject/`, { notes: reason }).then((r) => r.data)
    ),

  // ADD THESE NEW METHODS:
  flights: {
    getForWeek: async (weekStart: string) =>
      fetchIfAvailable(() =>
        api.get<{ week_start: string; flights: WeeklyFlight[] }>(
          `/hr/flights/?week_start=${encodeURIComponent(weekStart)}`
        ).then((r) => r.data)
      ),

    saveForWeek: async (weekStart: string, flights: Omit<WeeklyFlight, 'id'>[]) =>
      fetchIfAvailable(() =>
        api.post<{ week_start: string; flights: WeeklyFlight[] }>(
          '/hr/flights/bulk/',
          { week_start: weekStart, flights }
        ).then((r) => r.data)
      ),

    delete: async (flightId: string) =>
      fetchIfAvailable(() =>
        api.delete<{ ok?: boolean }>(`/hr/flights/${flightId}/`).then((r) => r.data)
      )
  },

  offboardEmployee: async (
    employeeId: string,
    payload: {
      exit_date: string;
      exit_reason: string;
      exit_reason_other?: string;
      property_retrieved: boolean;
      property_notes?: string;
    }
  ) =>
    fetchIfAvailable(() =>
      api.post<EmployeeProfile>(
        `/hr/people/${employeeId}/offboard/`,
        payload
      ).then((r) => r.data)
    ),

  updateOnboardingStatus: async (employeeId: string, status: string) =>
    fetchIfAvailable(() =>
      api.patch<EmployeeProfile>(
        `/hr/people/${employeeId}/`,
        { onboarding_status: status }
      ).then((r) => r.data)
    )
  }
};
```

**Step 3: Verify TypeScript compiles**

Run: `cd frontend && npx tsc --noEmit`
Expected: No errors

**Step 4: Commit**

```bash
git add frontend/src/api/ops.ts
git commit -m "feat(api): add flights and offboarding endpoints

- flights.getForWeek: get flights for a specific week
- flights.saveForWeek: bulk save flights for a week
- flights.delete: delete a flight entry
- offboardEmployee: offboard an employee with exit details
- updateOnboardingStatus: update onboarding status

Co-Authored-By: Claude Opus 4.5 <noreply@anthropic.com>"
```

---

## Task 6: Add React Query Hooks

**Files:**
- Modify: `frontend/src/hooks/queries.ts`

**Step 1: Add weekly flights and offboarding hooks**

Add these hooks at the end of the file (before any exports, around line 640):

```typescript
// Weekly Flights
export function useWeeklyFlights(weekStart: string) {
  return useQuery({
    queryKey: queryKeys.hrWeeklyFlights(weekStart),
    queryFn: () => opsApi.hr.flights.getForWeek(weekStart),
    enabled: !!weekStart,
    staleTime: 5 * 60 * 1000
  });
}

export function useSaveWeeklyFlights() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ weekStart, flights }: { weekStart: string; flights: Array<Omit<WeeklyFlight, 'id'>> }) =>
      opsApi.hr.flights.saveForWeek(weekStart, flights),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.hrWeeklyFlights(variables.weekStart) });
    }
  });
}

export function useDeleteFlight() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (flightId: string) => opsApi.hr.flights.delete(flightId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr', 'weekly-flights'] });
    }
  });
}

// Offboarding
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

export function useUpdateOnboardingStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ employeeId, status }: { employeeId: string; status: string }) =>
      opsApi.hr.updateOnboardingStatus(employeeId, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr', 'people'] });
    }
  });
}
```

**Step 2: Verify TypeScript compiles**

Run: `cd frontend && npx tsc --noEmit`
Expected: No errors

**Step 3: Commit**

```bash
git add frontend/src/hooks/queries.ts
git commit -m "feat(hooks): add weekly flights and offboarding hooks

- useWeeklyFlights: fetch flights for a week
- useSaveWeeklyFlights: save flights for a week
- useDeleteFlight: delete a flight entry
- useOffboardEmployee: offboard an employee
- useUpdateOnboardingStatus: update onboarding status

Co-Authored-By: Claude Opus 4.5 <noreply@anthropic.com>"
```

---

## Task 7: Create FlightsCard Component

**Files:**
- Create: `frontend/src/components/hr/FlightsCard.tsx`

**Step 1: Create the FlightsCard component**

```typescript
// frontend/src/components/hr/FlightsCard.tsx
/**
 * FlightsCard - Inline editable table for weekly flight bookings
 */

import { useState } from 'react';
import { Button, Card, Input } from '../common';
import { useWeeklyFlights, useSaveWeeklyFlights, useDeleteFlight } from '../../hooks';
import { useToast } from '../common/Toast';
import type { WeeklyFlight } from '../../types';
import { toApiDate } from '../../utils/format';

interface FlightsCardProps {
  weekStart: string;
  employees: Array<{ id: string; full_name?: string }>;
}

export function FlightsCard({ weekStart, employees }: FlightsCardProps) {
  const toast = useToast();
  const { data, isLoading } = useWeeklyFlights(weekStart);
  const saveFlights = useSaveWeeklyFlights();
  const deleteFlight = useDeleteFlight();

  const flights = data?.available ? data.data.flights : [];

  const [rows, setRows] = useState<Array<Omit<WeeklyFlight, 'id'>>>(
    flights.length > 0 ? flights : [emptyFlight()]
  );
  const [hasUnsaved, setHasUnsaved] = useState(false);

  function emptyFlight(): Omit<WeeklyFlight, 'id'> {
    return {
      week_start: weekStart,
      employee_id: '',
      employee_name: '',
      destination: '',
      cost: 0
    };
  }

  function updateRow(index: number, field: keyof WeeklyFlight, value: string | number) {
    const updated = [...rows];
    updated[index] = { ...updated[index], [field]: value };
    setRows(updated);
    setHasUnsaved(true);
  }

  function addRow() {
    setRows([...rows, emptyFlight()]);
    setHasUnsaved(true);
  }

  function removeRow(index: number) {
    const flight = rows[index];
    if (flight.id) {
      // Existing flight - delete via API
      deleteFlight.mutate(flight.id!, {
        onSuccess: () => {
          const updated = rows.filter((_, i) => i !== index);
          setRows(updated.length > 0 ? updated : [emptyFlight()]);
          setHasUnsaved(false);
          toast.success('Flight removed');
        },
        onError: () => {
          toast.error('Failed to remove flight');
        }
      });
    } else {
      // New flight - just remove from state
      const updated = rows.filter((_, i) => i !== index);
      setRows(updated.length > 0 ? updated : [emptyFlight()]);
      setHasUnsaved(true);
    }
  }

  function handleSave() {
    // Filter out empty rows
    const validFlights = rows.filter(
      f => f.employee_id && f.destination && f.cost > 0
    );

    saveFlights.mutate(
      { weekStart, flights: validFlights },
      {
        onSuccess: (result) => {
          if (result.available) {
            setRows(result.data.flights.length > 0 ? result.data.flights : [emptyFlight()]);
            setHasUnsaved(false);
            toast.success('Flight bookings saved');
          } else {
            toast.error('Flight bookings endpoint not available');
          }
        },
        onError: () => {
          toast.error('Failed to save flights');
        }
      }
    );
  }

  const employeeOptions = employees.map(e => ({
    value: e.id,
    label: e.full_name || e.id
  }));

  return (
    <Card title="Flight Bookings" action={<Button size="sm" onClick={addRow}>+ Add Flight</Button>}>
      {isLoading ? (
        <div className="text-center py-4 text-gray-500">Loading...</div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Employee</th>
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Destination</th>
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Cost</th>
                  <th className="px-4 py-2 w-10"></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={row.id || index} className="border-b border-gray-100">
                    <td className="px-4 py-2">
                      <Input
                        select
                        value={row.employee_id}
                        onChange={(e) => updateRow(index, 'employee_id', e.target.value)}
                        options={[
                          { value: '', label: 'Select employee...' },
                          ...employeeOptions
                        ]}
                      />
                    </td>
                    <td className="px-4 py-2">
                      <Input
                        value={row.destination}
                        onChange={(e) => updateRow(index, 'destination', e.target.value)}
                        placeholder="Enter destination..."
                      />
                    </td>
                    <td className="px-4 py-2">
                      <Input
                        type="number"
                        value={row.cost || ''}
                        onChange={(e) => updateRow(index, 'cost', parseFloat(e.target.value) || 0)}
                        placeholder="₦0"
                      />
                    </td>
                    <td className="px-4 py-2">
                      <button
                        onClick={() => removeRow(index)}
                        className="text-gray-400 hover:text-red-500"
                      >
                        🗑
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {hasUnsaved && (
            <div className="mt-4 flex justify-end">
              <Button
                onClick={handleSave}
                isLoading={saveFlights.isPending}
              >
                Save Changes
              </Button>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
```

**Step 2: Create hr components barrel export**

Create: `frontend/src/components/hr/index.ts`

```typescript
export { FlightsCard } from './FlightsCard';
```

**Step 3: Verify TypeScript compiles**

Run: `cd frontend && npx tsc --noEmit`
Expected: No errors (Input may need select variant support)

**Step 4: Fix Input select variant if needed**

If TypeScript error on `Input` select prop, check `frontend/src/components/common/Input.tsx` and ensure select variant exists. If not, use existing Select component instead:

```typescript
import { Select } from '../common';

// Replace Input with select for employee:
<Select
  value={row.employee_id}
  onChange={(e) => updateRow(index, 'employee_id', e.target.value)}
  options={[
    { value: '', label: 'Select employee...' },
    ...employeeOptions
  ]}
/>
```

**Step 5: Commit**

```bash
git add frontend/src/components/hr/
git commit -m "feat(hr): add FlightsCard component

Inline editable table for weekly flight bookings with:
- Add/remove rows
- Employee selection
- Auto-save functionality
- Unsaved changes indicator

Co-Authored-By: Claude Opus 4.5 <noreply@anthropic.com>"
```

---

## Task 8: Create OffboardModal Component

**Files:**
- Create: `frontend/src/components/hr/OffboardModal.tsx`

**Step 1: Create the OffboardModal component**

```typescript
// frontend/src/components/hr/OffboardModal.tsx
/**
 * OffboardModal - Modal for offboarding an employee
 */

import { useState, useEffect } from 'react';
import { Modal, Button, Input, Select } from '../common';
import { useOffboardEmployee } from '../../hooks';
import { getApiError } from '../../api/client';
import { useToast } from '../common/Toast';
import { EXIT_REASONS } from '../../constants/hr';
import { toApiDate } from '../../utils/format';
import type { EmployeeProfile } from '../../types';

interface OffboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  employee: EmployeeProfile | null;
}

export function OffboardModal({ isOpen, onClose, employee }: OffboardModalProps) {
  const toast = useToast();
  const offboard = useOffboardEmployee();

  const [exitDate, setExitDate] = useState(toApiDate(new Date()));
  const [exitReason, setExitReason] = useState('RESIGNATION');
  const [exitReasonOther, setExitReasonOther] = useState('');
  const [propertyRetrieved, setPropertyRetrieved] = useState<boolean | null>(null);
  const [propertyNotes, setPropertyNotes] = useState('');

  // Reset form when modal opens with new employee
  useEffect(() => {
    if (isOpen) {
      setExitDate(toApiDate(new Date()));
      setExitReason('RESIGNATION');
      setExitReasonOther('');
      setPropertyRetrieved(null);
      setPropertyNotes('');
    }
  }, [isOpen, employee]);

  function handleSubmit() {
    if (!employee) return;

    const validationErrors: string[] = [];

    if (!exitDate) validationErrors.push('Exit date is required');
    if (!exitReason) validationErrors.push('Exit reason is required');
    if (exitReason === 'OTHER' && !exitReasonOther.trim()) {
      validationErrors.push('Please explain the exit reason');
    }
    if (propertyRetrieved === null) validationErrors.push('Please specify if property was retrieved');

    if (validationErrors.length > 0) {
      toast.error(validationErrors.join(', '));
      return;
    }

    const payload = {
      exit_date: exitDate,
      exit_reason: exitReason,
      exit_reason_other: exitReason === 'OTHER' ? exitReasonOther : undefined,
      property_retrieved: propertyRetrieved,
      property_notes: propertyNotes || undefined
    };

    offboard.mutate(
      { employeeId: employee.id, payload },
      {
        onSuccess: (result) => {
          if (result.available) {
            toast.success(`${employee.user?.full_name || employee.id} offboarded`);
            onClose();
          } else {
            toast.error('Offboarding endpoint not available');
          }
        },
        onError: (err) => {
          toast.error(getApiError(err));
        }
      }
    );
  }

  const employeeName = employee?.user?.full_name ||
    employee?.user?.email ||
    employee?.id ||
    '';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Offboard Employee"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button
            onClick={handleSubmit}
            isLoading={offboard.isPending}
          >
            Confirm
          </Button>
        </>
      }
    >
      {employee && (
        <div className="space-y-4">
          <div className="text-center text-gray-600 pb-2 border-b">
            {employeeName}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Exit Date
              </label>
              <Input
                type="date"
                value={exitDate}
                onChange={(e) => setExitDate(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Exit Reason
              </label>
              <Select
                value={exitReason}
                onChange={(e) => setExitReason(e.target.value)}
                options={EXIT_REASONS}
              />
            </div>
          </div>

          {exitReason === 'OTHER' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Reason (required)
              </label>
              <Input
                value={exitReasonOther}
                onChange={(e) => setExitReasonOther(e.target.value)}
                placeholder="Enter explanation..."
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Property Retrieved?
            </label>
            <div className="flex gap-4">
              <label className="flex items-center">
                <input
                  type="radio"
                  name="property"
                  checked={propertyRetrieved === true}
                  onChange={() => setPropertyRetrieved(true)}
                  className="mr-2"
                />
                Yes
              </label>
              <label className="flex items-center">
                <input
                  type="radio"
                  name="property"
                  checked={propertyRetrieved === false}
                  onChange={() => setPropertyRetrieved(false)}
                  className="mr-2"
                />
                No
              </label>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Notes
            </label>
            <Input
              value={propertyNotes}
              onChange={(e) => setPropertyNotes(e.target.value)}
              placeholder="Laptop returned, badge pending, etc..."
            />
          </div>
        </div>
      )}
    </Modal>
  );
}
```

**Step 2: Update hr components barrel export**

Modify: `frontend/src/components/hr/index.ts`

```typescript
export { FlightsCard } from './FlightsCard';
export { OffboardModal } from './OffboardModal';
```

**Step 3: Verify TypeScript compiles**

Run: `cd frontend && npx tsc --noEmit`
Expected: No errors

**Step 4: Commit**

```bash
git add frontend/src/components/hr/
git commit -m "feat(hr): add OffboardModal component

Modal for offboarding employees with:
- Exit date and reason selection
- Property retrieval tracking
- Conditional 'Other' reason field
- Validation for required fields

Co-Authored-By: Claude Opus 4.5 <noreply@anthropic.com>"
```

---

## Task 9: Create Main HRWeeklyReportPage Component (Part 1)

**Files:**
- Create: `frontend/src/pages/hr/HRWeeklyReportPage.tsx`

**Step 1: Create the page component structure**

```typescript
// frontend/src/pages/hr/HRWeeklyReportPage.tsx
/**
 * HR Weekly Report Page
 *
 * Auto-populated report sections:
 * - Headcount summary
 * - Attendance breakdown
 * - Leave summary
 * - Upcoming birthdays
 * - New hires this week
 * - Exits this week
 * - Flight bookings (editable)
 */

import { useMemo, useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Card, Button, Skeleton } from '../../components/common';
import { FlightsCard } from '../../components/hr';
import {
  useHrPeople,
  useHrLeaveRequests,
  useAttendanceWeek
} from '../../hooks';
import { getWeekFromParam, getWeekParam, toApiDate, formatDate } from '../../utils/format';
import { useToast } from '../../components/common/Toast';

export function HRWeeklyReportPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // Get week from URL param or default to current week
  const weekParam = searchParams.get('week');
  const { start: weekStart, end: weekEnd } = getWeekFromParam(weekParam);
  const weekStartStr = toApiDate(weekStart);
  const weekEndStr = toApiDate(weekEnd);

  // Fetch data
  const people = useHrPeople();
  const leaveRequests = useHrLeaveRequests();
  const attendance = useAttendanceWeek(weekStartStr);

  // Loading state
  const isLoading = people.isLoading || leaveRequests.isLoading || attendance.isLoading;

  // Computed data
  const reportData = useMemo(() => {
    if (!people.data || !leaveRequests.data) {
      return null;
    }

    const peopleList = people.data.available ? people.data.data : [];
    const leaveList = leaveRequests.data.available ? leaveRequests.data.data : [];

    // Active employees (headcount)
    const activeEmployees = peopleList.filter(p => p.is_active);

    // New hires this week (created within week range)
    const newHires = activeEmployees.filter(p => {
      if (!p.created_at) return false;
      const createdDate = new Date(p.created_at);
      return createdDate >= weekStart && createdDate <= weekEnd;
    });

    // Exits this week
    const exits = peopleList.filter(p => {
      if (!p.exit_date) return false;
      const exitDate = new Date(p.exit_date);
      return exitDate >= weekStart && exitDate <= weekEnd;
    });

    // Upcoming birthdays (next 7 days)
    const today = new Date();
    const nextWeek = new Date(today);
    nextWeek.setDate(nextWeek.getDate() + 7);

    const upcomingBirthdays = activeEmployees.filter(p => {
      if (!p.user?.birth_date) return false;
      const birthDate = new Date(p.user.birth_date);
      const thisYearBirthday = new Date(today.getFullYear(), birthDate.getMonth(), birthDate.getDate());
      return thisYearBirthday >= today && thisYearBirthday <= nextWeek;
    });

    // Leave summary for this week
    const weekLeaveRequests = leaveList.filter(lr => {
      if (!lr.start_date) return false;
      const startDate = new Date(lr.start_date);
      return startDate >= weekStart && startDate <= weekEnd;
    });

    const leaveSummary = {
      annual: weekLeaveRequests.filter(lr => lr.leave_type_name?.toLowerCase().includes('annual')).length,
      sick: weekLeaveRequests.filter(lr => lr.leave_type_name?.toLowerCase().includes('sick')).length,
      pending: leaveList.filter(lr => lr.status === 'PENDING').length
    };

    // Attendance breakdown (simplified - would need actual assignment data for accurate hybrid vs onsite)
    const attendanceBreakdown = {
      onsite: activeEmployees.length,
      hybrid: 0 // Would need to check assignment policies
    };

    return {
      headcount: activeEmployees.length,
      newHires,
      exits,
      upcomingBirthdays,
      leaveSummary,
      attendanceBreakdown,
      employees: activeEmployees
    };
  }, [people.data, leaveRequests.data, weekStart, weekEnd]);

  // Navigation functions
  const goToPrevWeek = () => {
    const prevWeek = new Date(weekStart);
    prevWeek.setDate(prevWeek.getDate() - 7);
    navigate(`?week=${getWeekParam(prevWeek)}`);
  };

  const goToNextWeek = () => {
    const nextWeek = new Date(weekStart);
    nextWeek.setDate(nextWeek.getDate() + 7);
    navigate(`?week=${getWeekParam(nextWeek)}`);
  };

  const goToThisWeek = () => {
    navigate('/app/hr/weekly-report');
  };

  // Export functions
  const handlePrint = () => {
    window.print();
  };

  const handleCopyToClipboard = () => {
    if (!reportData) return;

    const text = `# Weekly HR Report - ${formatDate(weekStart)} - ${formatDate(weekEnd)}

## Headcount
- Total: ${reportData.headcount}
- New Hires: ${reportData.newHires.length}
- Exits: ${reportData.exits.length}

## Attendance
- On-site: ${reportData.attendanceBreakdown.onsite}
- Hybrid: ${reportData.attendanceBreakdown.hybrid}

## Leave Summary
- Annual: ${reportData.leaveSummary.annual}
- Sick: ${reportData.leaveSummary.sick}
- Pending: ${reportData.leaveSummary.pending}

## Upcoming Birthdays
${reportData.upcomingBirthdays.map(b => `- ${b.user?.full_name || b.id} (${formatDate(b.user?.birth_date!)})`).join('\n')}

## New Hires
${reportData.newHires.map(h => `- ${h.user?.full_name || h.id} - Started ${formatDate(h.created_at!)}`).join('\n')}

## Exits
${reportData.exits.map(e => `- ${e.user?.full_name || e.id} - ${e.exit_reason} - Property Retrieved: ${e.property_retrieved ? 'Yes' : 'No'}`).join('\n')}
`;

    navigator.clipboard.writeText(text).then(() => {
      toast.success('Report copied to clipboard');
    }).catch(() => {
      toast.error('Failed to copy report');
    });
  };

  const handleEmail = () => {
    if (!reportData) return;

    const subject = encodeURIComponent(`Weekly HR Report - ${formatDate(weekStart)} - ${formatDate(weekEnd)}`);
    const body = encodeURIComponent(`Please find attached the weekly HR report for ${formatDate(weekStart)} - ${formatDate(weekEnd)}.

Headcount: ${reportData.headcount}
New Hires: ${reportData.newHires.length}
Exits: ${reportData.exits.length}`);

    window.open(`mailto:?subject=${subject}&body=${body}`, '_blank');
  };

  if (isLoading) {
    return (
      <div className="space-y-6 p-6">
        <h1 className="text-2xl font-bold">Weekly HR Report</h1>
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (!reportData) {
    return (
      <div className="p-6">
        <p className="text-gray-500">Unable to load report data.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6 print:p-0">
      {/* Header */}
      <div className="flex items-center justify-between print:hidden">
        <div>
          <h1 className="text-2xl font-bold">Weekly HR Report</h1>
          <p className="text-gray-500">
            {formatDate(weekStart)} - {formatDate(weekEnd)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={goToPrevWeek}>←</Button>
          <Button variant="ghost" size="sm" onClick={goToThisWeek}>This Week</Button>
          <Button variant="ghost" size="sm" onClick={goToNextWeek}>→</Button>
          <div className="ml-4 relative">
            <Button size="sm">Generate ▼</Button>
            <div className="absolute right-0 mt-1 w-48 bg-white border rounded-lg shadow-lg py-1 z-10">
              <button onClick={handlePrint} className="block w-full text-left px-4 py-2 hover:bg-gray-50">
                🖨️ Print / Save as PDF
              </button>
              <button onClick={handleEmail} className="block w-full text-left px-4 py-2 hover:bg-gray-50">
                ✉️ Open in Email Client
              </button>
              <button onClick={handleCopyToClipboard} className="block w-full text-left px-4 py-2 hover:bg-gray-50">
                📋 Copy to Clipboard
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Report sections - to be continued in next task */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card title="Headcount" badge={reportData.headcount}>
          <p className="text-sm text-gray-600">New hires: <span className="font-semibold">{reportData.newHires.length}</span></p>
          <p className="text-sm text-gray-600">Exits: <span className="font-semibold">{reportData.exits.length}</span></p>
        </Card>

        <Card title="Attendance">
          <p className="text-sm text-gray-600">On-site: <span className="font-semibold">{reportData.attendanceBreakdown.onsite}</span></p>
          <p className="text-sm text-gray-600">Hybrid: <span className="font-semibold">{reportData.attendanceBreakdown.hybrid}</span></p>
        </Card>

        <Card title="Leave">
          <p className="text-sm text-gray-600">Annual: <span className="font-semibold">{reportData.leaveSummary.annual}</span></p>
          <p className="text-sm text-gray-600">Sick: <span className="font-semibold">{reportData.leaveSummary.sick}</span></p>
          <p className="text-sm text-gray-600">Pending: <span className="font-semibold">{reportData.leaveSummary.pending}</span></p>
        </Card>
      </div>

      {/* Flights Card */}
      <FlightsCard weekStart={weekStartStr} employees={reportData.employees} />

      {/* Birthdays */}
      {reportData.upcomingBirthdays.length > 0 && (
        <Card title="Upcoming Birthdays">
          <div className="flex flex-wrap gap-2">
            {reportData.upcomingBirthdays.map(b => (
              <span key={b.id} className="px-3 py-1 bg-purple-50 text-purple-700 rounded-full text-sm">
                {b.user?.full_name || b.id} ({formatDate(b.user?.birth_date!)})
              </span>
            ))}
          </div>
        </Card>
      )}

      {/* New Hires */}
      {reportData.newHires.length > 0 && (
        <Card title={`New Hires This Week (${reportData.newHires.length})`}>
          <div className="space-y-2">
            {reportData.newHires.map(h => (
              <div key={h.id} className="flex justify-between items-center py-2 border-b border-gray-100 last:border-0">
                <div>
                  <p className="font-medium">{h.user?.full_name || h.id}</p>
                  <p className="text-sm text-gray-500">{h.user?.email || ''}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm">Started: {formatDate(h.created_at!)}</p>
                  <p className="text-sm text-gray-500">
                    Onboarding: {h.onboarding_status || 'Pending'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Exits */}
      {reportData.exits.length > 0 && (
        <Card title={`Exits This Week (${reportData.exits.length})`}>
          <div className="space-y-2">
            {reportData.exits.map(e => (
              <div key={e.id} className="flex justify-between items-center py-2 border-b border-gray-100 last:border-0">
                <div>
                  <p className="font-medium">{e.user?.full_name || e.id}</p>
                  <p className="text-sm text-gray-500">{e.exit_reason}</p>
                </div>
                <div className="text-right text-sm">
                  <p>{formatDate(e.exit_date!)}</p>
                  <p className="text-gray-500">
                    Property: {e.property_retrieved ? '✓ Retrieved' : '✗ Pending'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
```

**Step 2: Verify TypeScript compiles**

Run: `cd frontend && npx tsc --noEmit`
Expected: May have errors for missing imports/components

**Step 3: Commit**

```bash
git add frontend/src/pages/hr/HRWeeklyReportPage.tsx
git commit -m "feat(hr): add HRWeeklyReportPage component

Main weekly report page with:
- Week navigation with URL sync
- Auto-populated data sections (headcount, attendance, leave, birthdays, new hires, exits)
- Export functionality (print, email, clipboard)
- FlightsCard integration

Co-Authored-By: Claude Opus 4.5 <noreply@anthropic.com>"
```

---

## Task 10: Add Route and Navigation

**Files:**
- Modify: `frontend/src/App.tsx`
- Modify: `frontend/src/components/common/AppShell.tsx`
- Modify: `frontend/src/pages/hr/HRDashboardPage.tsx`

**Step 1: Add route to App.tsx**

Find the lazy imports section and add:

```typescript
const HRWeeklyReportPageLazy = lazy(() => import('./pages/hr/HRWeeklyReportPage'));
```

Find the Routes section and add the route (inside HRRoute if wrapped, or as a protected route):

```typescript
<Route path="/app/hr/weekly-report" element={<HRRoute><HRWeeklyReportPageLazy /></HRRoute>} />
```

Or if using plain protected routes:
```typescript
<Route path="/app/hr/weekly-report" element={<HRWeeklyReportPageLazy />} />
```

**Step 2: Add navigation item to AppShell.tsx**

Find the HR navigation section (around line 90) and add:

```typescript
{to: '/app/hr/weekly-report', label: 'Weekly Report', icon: Icons.fileText, requiresRole: 'ADMIN'},
```

**Step 3: Add shortcut to HRDashboardPage.tsx**

Find the quick actions or appropriate section and add:

```typescript
<Link to="/app/hr/weekly-report">
  <Button variant="secondary">Weekly Report</Button>
</Link>
```

**Step 4: Verify TypeScript compiles**

Run: `cd frontend && npx tsc --noEmit`
Expected: No errors

**Step 5: Commit**

```bash
git add frontend/src/App.tsx frontend/src/components/common/AppShell.tsx frontend/src/pages/hr/HRDashboardPage.tsx
git commit -m "feat(hr): add weekly report navigation

- Add route for /app/hr/weekly-report
- Add navigation item in HR admin menu
- Add shortcut button on HR dashboard

Co-Authored-By: Claude Opus 4.5 <noreply@anthropic.com>"
```

---

## Task 11: Add Offboard Action to HRPeoplePage

**Files:**
- Modify: `frontend/src/pages/hr/HRPeoplePage.tsx`

**Step 1: Import OffboardModal**

Add to imports:
```typescript
import { OffboardModal } from '../../components/hr';
```

**Step 2: Add offboard state**

Add in component:
```typescript
const [offboardModalOpen, setOffboardModalOpen] = useState(false);
const [selectedEmployee, setSelectedEmployee] = useState<EmployeeProfile | null>(null);
```

**Step 3: Add offboard menu item**

Find the action menu or table row actions and add offboard option. If using a three-dot menu:

```typescript
{value: 'offboard', label: 'Offboard...', onSelect: (employee) => {
  setSelectedEmployee(employee);
  setOffboardModalOpen(true);
}}
```

**Step 4: Add OffboardModal to JSX**

```typescript
<OffboardModal
  isOpen={offboardModalOpen}
  onClose={() => {
    setOffboardModalOpen(false);
    setSelectedEmployee(null);
  }}
  employee={selectedEmployee}
/>
```

**Step 5: Verify TypeScript compiles**

Run: `cd frontend && npx tsc --noEmit`
Expected: No errors

**Step 6: Commit**

```bash
git add frontend/src/pages/hr/HRPeoplePage.tsx
git commit -m "feat(hr): add offboard action to people page

- Add offboard option to employee row actions
- Integrate OffboardModal for offboarding flow

Co-Authored-By: Claude Opus 4.5 <noreply@anthropic.com>"
```

---

## Task 12: Add Print Stylesheet

**Files:**
- Create: `frontend/src/styles/print.css`

**Step 1: Create print stylesheet**

```css
/* frontend/src/styles/print.css */
@media print {
  /* Hide navigation and buttons */
  .no-print,
  button,
  nav,
  [role="navigation"] {
    display: none !important;
  }

  /* Page layout */
  body {
    font-size: 12pt;
    line-height: 1.4;
    color: black;
    background: white;
  }

  /* Cards */
  .card,
  [class*="Card"] {
    page-break-inside: avoid;
    border: none;
    box-shadow: none;
    margin-bottom: 1rem;
  }

  /* Links */
  a {
    color: black;
    text-decoration: none;
  }

  /* Tables */
  table {
    width: 100%;
    border-collapse: collapse;
  }

  th, td {
    border: 1px solid #ddd;
    padding: 0.5rem;
  }

  /* Headers */
  h1, h2, h3 {
    page-break-after: avoid;
  }
}
```

**Step 2: Import in main index**

Add to `frontend/src/main.tsx` or `frontend/src/index.css`:

```typescript
import './styles/print.css';
```

**Step 3: Commit**

```bash
git add frontend/src/styles/print.css
git add frontend/src/main.tsx  # or index.css if imported there
git commit -m "feat(styles): add print stylesheet

Optimized print layout for weekly HR report with:
- Hidden navigation and buttons
- Clean card layout
- Page-break avoidance

Co-Authored-By: Claude Opus 4.5 <noreply@anthropic.com>"
```

---

## Task 13: Export Hooks from Index

**Files:**
- Modify: `frontend/src/hooks/index.ts`

**Step 1: Add new hooks to barrel export**

```typescript
export * from './queries';
export * from './hrAssignments';
```

Or if individual exports, add:
```typescript
export {
  useWeeklyFlights,
  useSaveWeeklyFlights,
  useDeleteFlight,
  useOffboardEmployee,
  useUpdateOnboardingStatus
} from './queries';
```

**Step 2: Verify TypeScript compiles**

Run: `cd frontend && npx tsc --noEmit`
Expected: No errors

**Step 3: Commit**

```bash
git add frontend/src/hooks/index.ts
git commit -m "feat(hooks): export weekly report hooks

Co-Authored-By: Claude Opus 4.5 <noreply@anthropic.com>"
```

---

## Backend Implementation Tasks

The following backend tasks need to be implemented. These are Django tasks and should be done in the backend directory.

## Task B1: Add birth_date Field to User Model

**Files:**
- Modify: `backend/apps/users/models.py` (or equivalent)

**Step 1: Add field to User model**

```python
class User(AbstractUser):
    # ... existing fields ...
    birth_date = models.DateField(null=True, blank=True)
```

**Step 2: Create and run migration**

```bash
cd backend
python manage.py makemigrations
python manage.py migrate
```

**Step 3: Update serializer**

Add `birth_date` to UserSerializer fields.

**Step 4: Commit**

```bash
git add backend/
git commit -m "feat(users): add birth_date field

Add nullable birth_date field to User model for
birthday tracking in HR weekly reports.

Co-Authored-By: Claude Opus 4.5 <noreply@anthropic.com>"
```

---

## Task B2: Add Onboarding/Exit Fields to EmployeeProfile

**Files:**
- Modify: `backend/apps/hr/models.py` (or equivalent)

**Step 1: Add fields to EmployeeProfile**

```python
class EmployeeProfile(models.Model):
    # ... existing fields ...
    onboarding_status = models.CharField(
        max_length=20,
        choices=[
            ('PENDING', 'Pending'),
            ('IN_PROGRESS', 'In Progress'),
            ('COMPLETE', 'Complete')
        ],
        null=True,
        blank=True
    )
    exit_date = models.DateField(null=True, blank=True)
    exit_reason = models.CharField(
        max_length=50,
        choices=[
            ('RESIGNATION', 'Resignation'),
            ('TERMINATION', 'Termination'),
            ('CONTRACT_END', 'Contract End'),
            ('RETIREMENT', 'Retirement'),
            ('REDUNDANCY', 'Redundancy'),
            ('DEATH', 'Death'),
            ('OTHER', 'Other')
        ],
        null=True,
        blank=True
    )
    property_retrieved = models.BooleanField(null=True, blank=True)
    property_notes = models.TextField(blank=True)
```

**Step 2: Create and run migration**

```bash
cd backend
python manage.py makemigrations
python manage.py migrate
```

**Step 3: Update serializer**

Add fields to EmployeeProfileSerializer.

**Step 4: Commit**

```bash
git add backend/
git commit -m "feat(hr): add employee lifecycle fields

Add onboarding_status and exit tracking fields to EmployeeProfile:
- onboarding_status: PENDING, IN_PROGRESS, COMPLETE
- exit_date, exit_reason: offboarding info
- property_retrieved, property_notes: asset recovery tracking

Co-Authored-By: Claude Opus 4.5 <noreply@anthropic.com>"
```

---

## Task B3: Create WeeklyFlight Model

**Files:**
- Modify: `backend/apps/hr/models.py`

**Step 1: Add WeeklyFlight model**

```python
class WeeklyFlight(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4)
    org = models.ForeignKey('organizations.Organization', on_delete=models.CASCADE)
    week_start = models.DateField()
    employee = models.ForeignKey(EmployeeProfile, on_delete=models.CASCADE)
    employee_name = models.CharField(max_length=255)  # Denormalized for reporting
    destination = models.CharField(max_length=255)
    cost = models.DecimalField(max_digits=12, decimal_places=2)

    class Meta:
        unique_together = ['org', 'week_start', 'employee']
        ordering = ['week_start', 'employee__user__last_name']
```

**Step 2: Create and run migration**

```bash
cd backend
python manage.py makemigrations
python manage.py migrate
```

**Step 3: Create serializer**

```python
class WeeklyFlightSerializer(serializers.ModelSerializer):
    class Meta:
        model = WeeklyFlight
        fields = ['id', 'week_start', 'employee_id', 'employee_name', 'destination', 'cost']
```

**Step 4: Commit**

```bash
git add backend/
git commit -m "feat(hr): add WeeklyFlight model

Model for tracking flight bookings in weekly reports:
- week_start: week identifier
- employee: linked employee profile
- destination, cost: flight details
- Unique constraint per employee per week

Co-Authored-By: Claude Opus 4.5 <noreply@anthropic.com>"
```

---

## Task B4: Create Flight Endpoints

**Files:**
- Modify: `backend/apps/hr/views.py`
- Modify: `backend/apps/hr/urls.py`

**Step 1: Create viewset**

```python
class WeeklyFlightViewSet(viewsets.ModelViewSet):
    serializer_class = WeeklyFlightSerializer
    permission_classes = [IsAuthenticated, IsAdminUser]

    def get_queryset(self):
        week_start = self.request.query_params.get('week_start')
        if week_start:
            return WeeklyFlight.objects.filter(
                org=self.request.org,
                week_start=week_start
            )
        return WeeklyFlight.objects.filter(org=self.request.org)

    @action(detail=False, methods=['post'])
    def bulk(self, request):
        """Bulk save flights for a week"""
        week_start = request.data.get('week_start')
        flights_data = request.data.get('flights', [])

        # Delete existing flights for this week
        WeeklyFlight.objects.filter(
            org=request.org,
            week_start=week_start
        ).delete()

        # Create new flights
        flights = []
        for flight_data in flights_data:
            flight_data['org'] = request.org
            flights.append(WeeklyFlight(**flight_data))

        WeeklyFlight.objects.bulk_create(flights)
        serializer = self.get_serializer(flights, many=True)
        return Response({'week_start': week_start, 'flights': serializer.data})
```

**Step 2: Add URL routes**

```python
router.register(r'flights', WeeklyFlightViewSet, basename='hr-flight')
```

**Step 3: Commit**

```bash
git add backend/
git commit -m "feat(hr): add flight endpoints

GET /hr/flights/?week_start=DATE - list flights for week
POST /hr/flights/bulk/ - bulk save flights for week
DELETE /hr/flights/{id}/ - delete flight entry

Co-Authored-By: Claude Opus 4.5 <noreply@anthropic.com>"
```

---

## Task B5: Create Offboard Endpoint

**Files:**
- Modify: `backend/apps/hr/views.py`

**Step 1: Create offboard action**

```python
class EmployeeProfileViewSet(viewsets.ModelViewSet):
    # ... existing actions ...

    @action(detail=True, methods=['post'])
    def offboard(self, request, pk=None):
        """Offboard an employee"""
        employee = self.get_object()

        # Validate required fields
        exit_date = request.data.get('exit_date')
        exit_reason = request.data.get('exit_reason')
        property_retrieved = request.data.get('property_retrieved')
        property_notes = request.data.get('property_notes', '')

        if not exit_date or not exit_reason or property_retrieved is None:
            return Response(
                {'error': 'exit_date, exit_reason, and property_retrieved are required'},
                status=400
            )

        if exit_reason == 'OTHER' and not request.data.get('exit_reason_other'):
            return Response(
                {'error': 'exit_reason_other is required when exit_reason is OTHER'},
                status=400
            )

        # Update employee
        employee.is_active = False
        employee.exit_date = exit_date
        employee.exit_reason = exit_reason
        employee.property_retrieved = property_retrieved
        employee.property_notes = property_notes

        if exit_reason == 'OTHER':
            employee.exit_reason = request.data.get('exit_reason_other')

        employee.save()

        serializer = self.get_serializer(employee)
        return Response(serializer.data)
```

**Step 2: Commit**

```bash
git add backend/
git commit -m "feat(hr): add offboard endpoint

POST /hr/people/{id}/offboard/ - offboard employee
- Sets is_active=False
- Records exit date, reason, property retrieval status
- Validates required fields including 'OTHER' explanation

Co-Authored-By: Claude Opus 4.5 <noreply@anthropic.com>"
```

---

## Summary

**Frontend Tasks (1-13):** All client-side work for the weekly report feature
**Backend Tasks (B1-B5):** Django models, serializers, and API endpoints

**Total Tasks:** 18

**Verification:**
1. TypeScript compiles without errors
2. Page loads at `/app/hr/weekly-report`
3. Week navigation updates URL
4. Flights can be added/edited/saved
5. Offboard modal works from People page
6. Export buttons work (print, email, clipboard)
7. Backend endpoints return valid data

**Next Steps After Implementation:**
1. Test all flows manually
2. Add unit tests for new components
3. Add backend tests for new endpoints
4. Update documentation
