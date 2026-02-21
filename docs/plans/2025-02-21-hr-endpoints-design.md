# HR Endpoints Design

**Date:** 2025-02-21
**Status:** Approved
**Author:** Claude (brainstorming session with user)

## Overview

This design defines three new HR endpoint groups to fully unlock HR capabilities for AquaERP:

1. **Staff Directory API** - Cross-organization search and editing
2. **Assignments API Enhancement** - Bulk creation, work area, GPS tracking
3. **User Provisioning API** - HR/IT collaborative user creation with approval flow

## Context

- Pilot company has 3 sub-companies (legal entities)
- Designed as SaaS: Organization = client, LegalEntity = sub-company
- HR staff (ADMIN role) needs visibility across all legal entities
- IT users are identified by `is_it_staff` boolean flag
- No salary tracking in current system

---

## 1. Staff Directory API

### Permissions

| Role | Can search cross-org? | Can edit? |
|------|----------------------|-----------|
| EMPLOYEE | No | No |
| MANAGER | No (own team only) | No |
| ADMIN (HR) | Yes | Yes |

### Endpoints

```
GET    /api/hr/staff-directory/
GET    /api/hr/staff-directory/?search={query}&legal_entity={id}&department={id}&role={role}
GET    /api/hr/staff-directory/{id}/
PATCH  /api/hr/staff-directory/{id}/
```

### Editable Fields (ADMIN only)

**EmployeeProfile:**
- `first_name`, `last_name`, `email`
- `department`
- `manager`
- `role` (EMPLOYEE/MANAGER/ADMIN)
- `legal_entity`
- `is_active`

**Protected (read-only for HR):**
- `is_staff`, `is_superuser`, `password`

### Behavior

- Returns employees across **all legal entities** within the requesting user's organization
- Filters by legal_entity, department, role, employment status
- Managers continue using existing `/api/hr/people/` for their team view

---

## 2. Assignment Enhancement

### New Model Fields

```python
class Assignment(AbstractBaseModel):
    # ... existing fields ...

    # New fields for work location tracking
    work_area = models.CharField(max_length=255, null=True, blank=True)
    check_in_lat = models.DecimalField(max_digits=10, decimal_places=7, null=True, blank=True)
    check_in_lng = models.DecimalField(max_digits=10, decimal_places=7, null=True, blank=True)
    check_in_time = models.DateTimeField(null=True, blank=True)
```

### Bulk Assignment Endpoint

```
POST   /api/hr/assignments/bulk/
```

**Request Body:**
```json
{
  "employee_ids": ["uuid1", "uuid2", "uuid3"],
  "client_id": "uuid",
  "project_id": "uuid",
  "site_id": "uuid",
  "work_area": "Building 3, Room 205",
  "start_date": "2025-03-01",
  "end_date": "2025-12-31",
  "policy": "STRICT_SITE"
}
```

**Response:**
- Success: 201 with list of created assignment IDs
- Partial failure: 207 with successes/failures
- Transaction: All succeed or all fail

---

## 3. User Provisioning API (HR + IT Workflow)

### New Model

```python
class UserProvisioning(AbstractBaseModel):
    """Pending user creation requests requiring cross-department approval."""

    class Status(models.TextChoices):
        PENDING_HR = 'PENDING_HR', 'Pending HR Approval'
        ACTIVE = 'ACTIVE', 'Active'
        REJECTED = 'REJECTED', 'Rejected'

    requested_by = models.ForeignKey(
        EmployeeProfile,
        on_delete=models.CASCADE,
        related_name='provisioning_requests'
    )
    employee_profile = models.OneToOneField(
        EmployeeProfile,
        on_delete=models.CASCADE,
        related_name='provisioning'
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING_HR
    )
    approved_by = models.ForeignKey(
        EmployeeProfile,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='approved_provisionings'
    )
    notes = models.TextField(blank=True)
```

### Workflow

| Creator | Initial State | Next Step | Activator |
|---------|--------------|-----------|-----------|
| HR (`is_it_staff=false`) | Creates EmployeeProfile + User | Directly ACTIVE | HR (implicit) |
| IT (`is_it_staff=true`) | Creates EmployeeProfile + User | PENDING_HR | HR approves |

### Endpoints

```
# User creation (both HR and IT can use)
POST   /api/hr/provisioning/create/

# Approval queue for HR (to approve IT-created users)
GET    /api/hr/provisioning/pending/
POST   /api/hr/provisioning/{id}/approve/
POST   /api/hr/provisioning/{id}/reject/
```

### Permission Logic

- New permission class: `IsITStaff` - checks `employee_profile.is_it_staff`
- HR ADMIN can approve `PENDING_HR` requests
- IT staff can create users but they go to pending state

---

## 4. IT Staff Identification

### Approach: Boolean Flag on EmployeeProfile

```python
class EmployeeProfile(AbstractBaseModel):
    # ... existing fields ...
    is_it_staff = models.BooleanField(default=False)
```

### Permission Class

```python
class IsITStaff(permissions.BasePermission):
    def has_permission(self, request, view):
        return getattr(
            request.user.employee_profile,
            'is_it_staff',
            False
        )
```

### Migration Required

1. Add `is_it_staff` field to EmployeeProfile
2. Data migration: Set `is_it_staff=True` for David (admin@yemisub.com)

---

## 5. Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         AquaERP Frontend                        │
├─────────────────────────────────────────────────────────────────┤
│  Staff Directory Page  │  Assignment Wizard  │  User Provisioning│
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│                      API Gateway / DRF                          │
├─────────────────────────────────────────────────────────────────┤
│  /api/hr/staff-directory/   │  /api/hr/assignments/bulk/        │
│  /api/hr/provisioning/      │                                   │
└────────────────────────┬────────────────────────────────────────┘
                         │
         ┌───────────────┼───────────────┐
         ▼               ▼               ▼
    ┌─────────┐    ┌─────────┐    ┌─────────┐
    │   hr/   │    │  core/  │    │  audit/ │
    │  views  │    │ models  │    │   log   │
    └─────────┘    └─────────┘    └─────────┘
         │               │               │
         └───────────────┼───────────────┘
                         ▼
                    ┌─────────┐
                    │ Database│
                    └─────────┘
```

### Key Architectural Decisions

| Concern | Approach |
|---------|----------|
| Cross-org filtering | Query-level filtering by `org` field in views |
| IT permissions | New `IsITStaff` permission class using boolean flag |
| Audit trail | Reuse existing `audit/` app for all provisioning state changes |
| Bulk assignment | Transaction wrapper - all succeed or all fail |

---

## 6. Error Handling

| Scenario | HTTP Status | Response |
|----------|-------------|----------|
| Cross-org request without admin role | 403 | `{"detail": "Insufficient permissions for cross-organization access"}` |
| Bulk assignment with invalid employee_id | 400 | `{"invalid_ids": ["uuid1", "uuid2"], "message": "Some employee IDs are invalid"}` |
| Duplicate email in user creation | 400 | `{"email": ["A user with this email already exists"]}` |
| Approving non-existent provisioning request | 404 | `{"detail": "Provisioning request not found"}` |
| IT user tries to approve own request | 403 | `{"detail": "Cannot approve your own request"}` |

---

## 7. Frontend Changes Required

### TypeScript Types (`frontend/src/types/index.ts`)

```typescript
// Staff Directory
interface StaffDirectoryFilters {
  search?: string;
  legal_entity?: string;
  department?: string;
  role?: 'EMPLOYEE' | 'MANAGER' | 'ADMIN';
}

interface StaffDirectoryEdit {
  first_name?: string;
  last_name?: string;
  email?: string;
  department?: string;
  manager?: string;
  role?: 'EMPLOYEE' | 'MANAGER' | 'ADMIN';
  legal_entity?: string;
  is_active?: boolean;
}

// Assignments
interface BulkAssignmentRequest {
  employee_ids: string[];
  client_id: string;
  project_id: string;
  site_id?: string;
  work_area?: string;
  start_date: string;
  end_date: string;
  policy: 'CAPTURE_ONLY' | 'STRICT_SITE' | 'ADHOC';
}

// Provisioning
interface ProvisioningRequest {
  id: string;
  status: 'PENDING_HR' | 'ACTIVE' | 'REJECTED';
  requested_by: string;
  employee_profile: EmployeeProfile;
  approved_by?: string;
  notes?: string;
}

interface CreateUserRequest {
  email: string;
  first_name: string;
  last_name: string;
  department: string;
  legal_entity: string;
  role: 'EMPLOYEE' | 'MANAGER' | 'ADMIN';
  is_it_staff: boolean;  // Checkbox in UI
}
```

### UI Components

1. **Staff Directory Page** - New page with search, filters, edit modal
2. **Assignment Wizard** - Enhanced with multi-select for employees
3. **User Creation Form** - Add "IT Staff" checkbox
4. **Provisioning Queue** - New page for HR admins to approve IT requests

---

## 8. Testing Strategy

| Layer | Coverage |
|-------|----------|
| Model | Assignment new fields, UserProvisioning status transitions, is_it_staff default |
| API | Cross-org filtering, permission checks (IsITStaff, IsOrgAdmin), bulk creation transaction |
| Integration | HR creates → active flow, IT creates → HR approves → active flow |

---

## 9. Integration with Existing Code

### What Fits Well ✓

| Component | Integration Quality |
|-----------|---------------------|
| Staff directory filters | Direct extension of `/api/hr/people/` |
| Assignment model | Simple field addition, no breaking changes |
| Bulk assignment endpoint | Follows existing single-create pattern |
| Audit logging | Reuse existing `audit/` app |
| Permission classes | Add one new (`IsITStaff`) |

### Required Changes △

| Change | Impact |
|--------|--------|
| New `is_it_staff` field | Schema migration + data migration for David |
| New `UserProvisioning` model | Schema migration |
| New permission class `IsITStaff` | New file in `hr/permissions.py` |
| Frontend types | Add interfaces to `types/index.ts` |

---

## 10. Future Considerations

### Shelved for Future Version

- HR Reports (headcount, turnover, utilization, leave trends)
- Organization settings (working hours, overtime rules, holiday calendars)

### Extensibility Notes

- If more special departments are needed (Finance, Security), consider migrating to Django Groups
- GPS tracking for assignments can be extended to full geofencing validation
- Staff directory could support export (CSV/Excel) in future iteration

---

## Appendix: Current David User State

```
Role:       EMPLOYEE
Department: Administration
Is Active:  True
```

**Action Required:** Set `is_it_staff=True` for David in data migration.
