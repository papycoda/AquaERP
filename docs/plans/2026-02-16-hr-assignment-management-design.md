# HR Assignment Management - Design Document

**Date:** 2026-02-16
**Status:** Approved
**Approach:** Approach A - HR Module with Dedicated Assignment Views

---

## Overview

Enable HR administrators to create, manage, and safely end employee assignments to clients, projects, and sites. Includes overlap validation, policy conflict checking, and bulk operations.

---

## Architecture

### Backend Structure

```
hr/
├── serializers.py          # Add HRAssignmentSerializer, HRAssignmentCreateSerializer
├── views.py                # Add HR assignment viewsets
├── urls.py                 # Add /work/assignments/ routes
├── validators.py           # New: overlap and policy validation logic
└── services.py             # New: bulk operations, reassignment logic

frontend/src/
├── hooks/hrAssignments.ts  # New: hooks for HR assignment operations
├── pages/hr/
│   └── HRWorkAssignmentsPage.tsx  # Replace placeholder with full UI
└── components/hr/
    └── AssignmentForm.tsx   # New: assignment creation/edit form
```

### API Endpoints

| Method | Endpoint | Purpose |
|--------|----------|---------|
| GET | `/api/hr/work/assignments/` | List all assignments (filtered, paginated) |
| POST | `/api/hr/work/assignments/` | Create new assignment |
| GET | `/api/hr/work/assignments/{id}/` | Get assignment details |
| PATCH | `/api/hr/work/assignments/{id}/` | Update assignment |
| DELETE | `/api/hr/work/assignments/{id}/` | Delete assignment |
| POST | `/api/hr/work/assignments/{id}/end/` | Safely end assignment |
| POST | `/api/hr/work/assignments/bulk/` | Bulk create/update |
| GET | `/api/hr/work/assignments/overlaps/` | Check for conflicts |

---

## Data Model

Reusing existing `Assignment` model from `core/models.py` (no changes needed):

```python
class Assignment(AbstractBaseModel):
    employee → ForeignKey(EmployeeProfile)
    legal_entity → ForeignKey(LegalEntity)
    client → ForeignKey(Client)
    project → ForeignKey(Project)
    site → ForeignKey(ClientSite, nullable)
    policy → choices: CAPTURE_ONLY | STRICT_SITE | ADHOC
    start_date → DateField (nullable)
    end_date → DateField (nullable)
    is_active → BooleanField
```

---

## Serializers

### HRAssignmentSerializer (List)
Enriched display fields:
- `employee_name`, `employee_email`
- `legal_entity_name`, `client_name`, `project_name`, `site_name`
- `duration_days` (calculated)
- `status` ('ACTIVE', 'SCHEDULED', 'ENDED')

### HRAssignmentCreateSerializer (Create/Update)
Same fields with `.validate()` method for overlap checking

### HRBulkAssignmentSerializer
- `create` - List of assignments to create
- `update` - List of assignments to update
- `end` - List of assignment IDs to end

---

## Validation Logic

### Overlap Rules

| New Assignment | Existing | Conflict? |
|----------------|----------|-----------|
| CAPTURE_ONLY | CAPTURE_ONLY | Yes |
| CAPTURE_ONLY | STRICT_SITE | Yes |
| CAPTURE_ONLY | ADHOC | Yes |
| STRICT_SITE | STRICT_SITE | Yes |
| STRICT_SITE | ADHOC | Yes |
| ADHOC | ADHOC | **No** |

**Location:** `hr/validators.py`

```python
def validate_assignment_overlap(employee, start_date, end_date,
                                 policy, exclude_id=None):
    # Find overlapping date range assignments
    # Filter out ADHOC vs ADHOC
    # Return list of conflicting assignments
```

### Safe End Assignment

**Flow:**
1. Validate `end_date >= start_date`
2. Check for pending/unsubmitted attendance records
3. Set `is_active = False`
4. Set `end_date` if not provided
5. Create audit log entry
6. Return updated assignment

---

## Error Handling

### Error Response Formats

**Overlap Conflict (400):**
```json
{
  "error": "ASSIGNMENT_OVERLAP",
  "message": "Assignment conflicts with existing assignments",
  "conflicts": [...]
}
```

**Invalid Date Range (400):**
```json
{
  "error": "INVALID_DATE_RANGE",
  "message": "end_date must be after start_date"
}
```

**Active Attendance Exists (400):**
```json
{
  "error": "ACTIVE_ATTENDANCE_EXISTS",
  "message": "Cannot end assignment with unsubmitted attendance",
  "pending_days": 5
}
```

### Edge Cases

| Scenario | Handling |
|----------|----------|
| Start date > End date | Validation error |
| Overlapping dates (non-ADHOC) | Return conflicts, allow force option |
| Ending with pending attendance | Block with warning |
| Deleting with historical data | Soft delete or block |
| Employee on leave during assignment | Warning, not blocked |
| Site geofence not configured | Warning when STRICT_SITE |

---

## Frontend Components

### Page Layout

```
┌─────────────────────────────────────────────────────────┐
│  Work Assignments                        [Create +]     │
│  Assign employees to projects, entities, policies       │
├─────────────────────────────────────────────────────────┤
│  Filters: [Search] [Entity ▼] [Client ▼] [Status ▼]   │
├─────────────────────────────────────────────────────────┤
│  Assignment Cards (list)                                │
│  ┌─────────────────────────────────────────────────┐   │
│  │ John Doe                 Engineering    Active  │   │
│  │ Client A → Project X → Site Y                  │   │
│  │ Jan 15, 2026 - Dec 31, 2026  •  STRICT_SITE    │   │
│  │ [Edit] [End Assignment]                        │   │
│  └─────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────┘
```

### Hooks

```typescript
// hooks/hrAssignments.ts
useHrAssignments(filters)        // List with filters
useHrCreateAssignment()          // Create new
useHrUpdateAssignment(id)        // Update existing
useHrEndAssignment(id)           // Safe end
useHrBulkAssignments()           // Bulk operations
useCheckOverlaps(data)           // Validation helper
```

---

## State Management

When reassigning or ending an assignment:
- **Soft end:** Set `is_active=False`, preserve historical record
- Create new assignment for reassignment
- Full audit trail via `audit.services.log_action()`

---

## Testing Strategy

### Backend Tests

**Unit Tests:**
- `test_create_assignment_success()`
- `test_create_assignment_overlap_rejected()`
- `test_create_assignment_adhoc_overlap_allowed()`
- `test_end_assignment_success()`
- `test_end_assignment_with_pending_attendance_blocked()`
- `test_bulk_create_mixed_success_failure()`
- `test_update_assignment_dates_no_overlap()`

**Integration Tests:**
- `test_assignment_list_filter_by_employee()`
- `test_assignment_list_filter_by_client()`
- `test_assignment_end_creates_audit_log()`

**Edge Cases:**
- `test_assignment_start_after_end_date()`
- `test_assignment_nonexistent_site()`
- `test_assignment_deleted_employee()`

### Testing Checkpoints

1. **After serializers:** Verify serializers render correctly
2. **After views:** Verify endpoints return 200/400 as expected
3. **After validation:** Test overlap scenarios
4. **After frontend:** Test full flow in browser

---

## Success Criteria

- HR can create assignments with all required fields
- Overlap validation prevents conflicting attendance policies
- Assignments can be safely ended with audit trail
- Bulk operations for efficient data management
- Frontend displays assignments with filters and search
- No breaking changes to existing code

---

## Future Enhancements (Out of Scope)

- Geofence visualization on map
- Assignment templates for common patterns
- Automated assignment suggestions
- Calendar view of assignments
- Export to CSV/PDF
