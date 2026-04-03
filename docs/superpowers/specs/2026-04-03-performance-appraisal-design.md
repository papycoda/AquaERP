# Performance Appraisal Module Design

**Status:** Approved
**Date:** 2026-04-03
**Author:** Claude Code + User Collaboration

## Overview

A multi-tenant performance appraisal module for AquaERP that supports configurable review templates, appraisal cycles, self-review, manager review, optional secondary review, sign-off, development plans, and reporting.

## Domain Boundaries

### Configuration Layer (HR/Admin)
- Rating scales (`RatingScale`, `RatingScaleOption`)
- Templates (`PerformanceTemplate`, `PerformanceTemplateSection`, `PerformanceTemplateItem`)
- Template scopes (`PerformanceTemplateScope`)

### Runtime Layer (Transactional)
- Cycles (`PerformanceCycle`)
- Appraisals (`AppraisalRecord`)
- Reviewers (`AppraisalReviewerAssignment`)
- Responses (`AppraisalResponse`)
- Scores (`AppraisalSectionScore`)
- Sign-offs (`AppraisalSignoff`)
- Development plans (`DevelopmentPlan`)

### Reporting Layer (Read-Oriented)
- HR dashboard queries
- Manager dashboard queries
- Exports (CSV, PDF)

All models inherit from `AbstractBaseModel` for automatic `org` scoping.

## Architectural Decisions

### 1. Template Versioning with Enforced Immutability

**Decision:** Single `PerformanceTemplate` table with status flag + model-level save hook enforcement.

**Rationale:**
- Simpler than separate version tables for V1
- Save hook prevents accidental mutations of ACTIVE templates
- Clear `activated_at` and `activated_by` audit fields

**Implementation:**
```python
def save(self, *args, **kwargs):
    if self.pk and self.status == self.Status.ACTIVE:
        current = PerformanceTemplate.objects.get(pk=self.pk)
        if current.status == self.Status.ACTIVE:
            raise ValueError("Cannot modify an active template. Create a new version instead.")
    super().save(*args, **kwargs)
```

### 2. Explicit State Machine Service

**Decision:** All state transitions go through `AppraisalWorkflow` service with centralized validation.

**Rationale:**
- Single source of truth for valid transitions
- Consistent audit logging
- Permission validation in one place
- Easy to test and extend

**State Transitions:**
```
NOT_ASSIGNED → ASSIGNED → SELF_REVIEW → UNDER_REVIEW → READY → PENDING_SIGNOFF → PUBLISHED → ACKNOWLEDGED
                     ↓                                                                         ↑
                   LOCKED ←──────────────────────────────────────────────────────────────────┘
```

### 3. Hybrid Scoring Model

**Decision:** Enum-based `scoring_model` + JSON `scoring_params` for flexibility.

**Scoring Models:**
- `PRIMARY_ONLY` - Primary reviewer drives score (default V1)
- `WEIGHTED_AVERAGE` - Combine reviewers with weights
- `AVERAGE_ALL` - All reviewers equally
- `SELF_PLUS_PRIMARY` - Self and primary combined

**Rationale:**
- Type-safe core decision via enum
- Flexible parameters via JSON
- Easy to add new models without migrations

### 4. Bulk-Optimized Template Resolution

**Decision:** Pre-compute department-to-template mapping during bulk assignment.

**Rationale:**
- Avoids N+1 queries when assigning 500+ employees
- Single query to fetch all templates and scopes
- Build resolution map in memory

### 5. Single Source of Truth for Reviewers

**Decision:** `AppraisalReviewerAssignment` is the canonical reviewer mapping.

**Rationale:**
- No duplicate reviewer fields across tables
- Supports variable reviewer roles (self, primary, secondary, dept head)
- Configurable contribution mode (official, advisory, none)
- Tracks status and due date per assignment

## Data Models

See the main design document for full model definitions. Key relationships:

```
PerformanceCycle
    └── AppraisalRecord (1 per employee per cycle)
            ├── AppraisalReviewerAssignment (multiple reviewers)
            │       └── AppraisalResponse (answers per template item)
            ├── AppraisalSectionScore (persisted scores per context)
            ├── AppraisalSignoff (approvals/acknowledgments)
            ├── DevelopmentPlan (post-review action items)
            └── template_snapshot (frozen template JSON)
```

## Services

### Workflow Service (`performance/services/workflow.py`)

- `AppraisalWorkflow.transition(appraisal, to_status, actor)` - Main transition method
- `can_transition(from_status, to_status)` - Validates transition
- `_can_actor_act(actor, appraisal, action)` - Permission check

### Scoring Service (`performance/services/scoring.py`)

- `ScoringEngine.calculate_official_score(appraisal)` - Main entry point
- `calculate_section_score(appraisal, section, context)` - Per-section scoring
- Model-specific methods: `_primary_only`, `_weighted_average`, etc.

### Template Resolution (`performance/services/template_resolution.py`)

- `TemplateResolver.resolve(org, employee, cycle)` - Single employee
- `resolve_bulk(cycle, employee_queryset)` - Bulk with map

## API Endpoints

### Configuration
- `GET/POST /api/performance/rating-scales/`
- `GET/POST /api/performance/templates/`
- `GET/PATCH /api/performance/templates/{id}/`
- `POST /api/performance/templates/{id}/clone/`
- `POST /api/performance/templates/{id}/activate/`

### Cycles
- `GET/POST /api/performance/cycles/`
- `GET/PATCH /api/performance/cycles/{id}/`
- `POST /api/performance/cycles/{id}/assign/`

### Appraisals
- `GET /api/performance/appraisals/`
- `GET /api/performance/appraisals/{id}/`
- `POST /api/performance/appraisals/{id}/save-draft/`
- `POST /api/performance/appraisals/{id}/submit-self/`
- `POST /api/performance/appraisals/{id}/submit-primary/`
- `POST /api/performance/appraisals/{id}/publish/`
- `POST /api/performance/appraisals/{id}/acknowledge/`

### Development Plans
- `GET/POST /api/performance/appraisals/{id}/development-plans/`
- `PATCH /api/performance/development-plans/{id}/`

### Reporting
- `GET /api/performance/dashboard/hr/`
- `GET /api/performance/dashboard/managers/`
- `GET /api/performance/cycles/{id}/export/`

## Permissions

Permission is determined by role + appraisal status + reviewer assignment:

| Status | Employee | Manager | HR/Admin | Assigned Reviewer |
|--------|----------|---------|----------|-------------------|
| ASSIGNED | VIEW/EDIT_SELF | VIEW | VIEW/EDIT | VIEW/EDIT_ASSIGNED |
| UNDER_REVIEW | VIEW | VIEW/EDIT_ASSIGNED | VIEW/EDIT | VIEW/EDIT_ASSIGNED |
| PUBLISHED | VIEW/ACKNOWLEDGE | VIEW | VIEW/EDIT | VIEW |

## Database Indexes

Critical indexes for performance:
- `AppraisalRecord: (cycle, status)`, `(employee)`, `(org, cycle)`
- `AppraisalReviewerAssignment: (reviewer, status)`, `(appraisal, status)`
- `AppraisalResponse: (appraisal)`, `(appraisal, is_submitted)`

## Frontend Architecture

### API Client
Centralized client in `frontend/src/api/performance.ts` with typed methods.

### Query Keys
Defined in `frontend/src/api/query-keys.ts` using TanStack Query patterns.

### Types
Full TypeScript interfaces in `frontend/src/types/performance.ts` matching serializer fields.

### Components
- `AppraisalProgressHeader` - Status indicator
- `SectionRenderer` - Dynamic form rendering from template snapshot
- `RatingScaleInput` - Rating picker
- `ScoreSummaryCard` - Score display
- `SignoffPanel` - Approvals/acknowledgments

## Delivery Order

1. **Phase 1 (Weeks 1-2):** Models + indexes + basic tests
2. **Phase 2 (Weeks 3-4):** Template CRUD + builder UI
3. **Phase 3 (Weeks 5-6):** Cycles + assignment engine
4. **Phase 4 (Weeks 7-9):** Review workflow + scoring
5. **Phase 5 (Weeks 10-11):** Sign-off + development plans
6. **Phase 6 (Weeks 12-13):** Dashboards + exports

## Anti-Decisions

- No separate appraisal audit table (reuse `audit.AuditLog`)
- No job-role scoping in V1 (department-only)
- No separate template version table (status flag + hook)
- No role-master-data model until explicitly needed
- No PDF-driven data model (workflow first)
