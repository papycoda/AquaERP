# AquaERP Simplification Plan

**Date:** 2026-02-22  
**Status:** Implemented  
**Objective:** Reduce complexity while preserving core value (attendance-derived timesheets + HR workforce planning).

---

## Scope

- Remove worklog subsystem end-to-end.
- Remove persisted `TimesheetDay` records.
- Consolidate attendance exception codes.
- Align API contracts, docs, and frontend behavior.

---

## Implementation Status

- [x] Worklogs app removed from backend runtime and routes.
- [x] Worklog frontend page, hooks, API client, and navigation removed.
- [x] `TimesheetDay` model removed; daily values computed on-demand.
- [x] `Timesheet.total_worklog_minutes` removed.
- [x] Exception codes consolidated to 5 canonical codes.
- [x] Data migration added for legacy exception code remap/cleanup.
- [x] Holiday impact metrics simplified (attendance + leave only).
- [x] Tests/build/checks executed successfully.

---

## What Changed

### 1. Worklogs Removal

**Before**
- Dedicated `worklogs` Django app and `/api/worklogs/*` endpoints.
- Frontend `/app/worklog` route and related queries/types.

**After**
- No worklog app and no worklog API endpoints.
- Attendance is the sole source for worked-time computation.

### 2. Timesheet Simplification

**Before**
- `Timesheet` + persisted `TimesheetDay` records.
- Worklog-related totals included in timesheet model.

**After**
- Single persisted `Timesheet` record per employee/week.
- Detail serializer exposes computed `daily_breakdown`:
  - `date`
  - `attendance_minutes`
  - `break_minutes`
  - `flags_count`
- Weekly totals remain persisted: `total_attendance_minutes`, `expected_minutes`, `extra_minutes`.

### 3. Exception Code Consolidation

**Canonical codes now**
- `GPS_ISSUE`
- `SUSPICIOUS_ACTIVITY`
- `SESSION_ERROR`
- `GEOFENCE_VIOLATION`
- `MISSING_CLOCK_OUT`

**Migration behavior**
- Legacy GPS/device/offline/session variants remapped to canonical codes.
- Break edge-case codes removed (`BREAK_OVERLAP`, `BREAK_END_WITHOUT_START`).

### 4. API/Contract Alignment

- Removed `auto_worklog` contract from attendance response.
- Updated frontend types and manager exception filters.
- Updated docs/spec references to remove worklog endpoints/fields.

---

## Validation Results

Executed successfully:

```powershell
python manage.py test core.tests.test_acceptance core.tests.test_endpoints_e2e -v 2
python manage.py check
python manage.py makemigrations --check --dry-run
cd frontend
npm run build
```

---

## Remaining Follow-Up (Optional)

1. Remove `WORK_LOG_ENTRY` from `ExceptionFlag.EntityType` if no historical data/integration depends on it.
2. Regenerate OpenAPI schema from code after adding explicit serializer metadata to GenericAPIView endpoints for cleaner contracts.
