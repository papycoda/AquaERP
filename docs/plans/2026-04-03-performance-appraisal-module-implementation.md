# Performance Appraisal Module Architecture Plan

**Goal:** Build a reusable, tenant-safe performance appraisal module for AquaERP that supports configurable review templates, appraisal cycles, self-review, manager review, optional secondary review, sign-off, development plans, and reporting without hardcoding department-specific forms.

## Decision Summary

1. Build this as a new `performance` app, not inside `hr/`.
2. Keep the design explicitly multi-tenant: all performance data is org-scoped.
3. Separate the module into three layers:
   - configuration: templates, scopes, rating scales
   - runtime: cycles, appraisals, responses, sign-offs
   - reporting: dashboards and exports
4. Scope templates by `Department` in V1. Do not use `EmployeeProfile.role` for job-role logic.
5. Treat activated template versions as immutable.
6. Snapshot the resolved template onto each appraisal record at assignment time.
7. Use `AppraisalReviewerAssignment` as the single source of truth for reviewers.
8. Put workflow transitions and score calculation in services, not serializers or frontend code.
9. Reuse the existing `audit` and `notifications` apps instead of inventing parallel subsystems.
10. Do not let PDF export shape the core data model. Workflow and scoring come first.

## Why This Architecture Fits This Repo

### Existing platform constraints
- The repo already uses org-scoped models, `TenantManager`, and `TenantMiddleware` for tenant isolation.
- `Department` exists and is tenant-local.
- `EmployeeProfile.role` is an access-control role (`EMPLOYEE`, `MANAGER`, `ADMIN`), not a job title.
- The repo already has a generic audit log service and a notifications app.

### What that means here
- Different companies can have completely different department structures.
- Templates, cycles, dashboards, and reviewer assignments must be per-org, not shared globally.
- "Global template" can only mean global within one org.
- Any design based on department names or cross-org shared templates would be a mistake in this codebase.

## Domain Boundaries

### 1. Configuration layer
This is owned by HR/Admin within an org.

Contains:
- rating scales
- performance templates
- template scopes
- template sections and items

Rules:
- draft templates are editable
- activated templates are immutable
- new changes after activation create a new version

### 2. Runtime layer
This is the transactional heart of the module.

Contains:
- performance cycles
- appraisal records
- reviewer assignments
- responses
- section scores
- final summaries
- sign-offs
- development plans

Rules:
- one appraisal record per employee per cycle per org
- appraisals always reference one resolved template version
- runtime records must never depend on mutable live template definitions

### 3. Reporting layer
This is read-oriented.

Contains:
- HR dashboard queries
- manager dashboard queries
- CSV/PDF/export views

Rules:
- start with query-based reporting over runtime tables
- do not add a separate reporting database or warehouse in V1
- add denormalized read models only if reporting becomes a real bottleneck

## Multi-Tenant Rules

This module must follow the repo's existing tenant model exactly.

- every performance model should be org-scoped
- prefer inheriting from `core.models.AbstractBaseModel`
- every queryset must be constrained by the requester's org
- every foreign key assignment must validate org consistency
- reviewer lookup must only return employees in the current org
- dashboard aggregates must never mix orgs
- exports must only include records from the current org

Required validation examples:
- template scope department must belong to the same org as the template
- appraisal employee must belong to the same org as the cycle
- assigned reviewer must belong to the same org as the appraisal
- development plan owner must belong to the same org as the appraisal

Required tests:
- create at least two orgs with different departments
- prove template lookup, reviewer lookup, appraisal list, dashboard totals, and export all stay org-local

## V1 Scoping Decision

### Use department-scoped templates first
V1 should support:
- org-wide templates
- department-scoped templates
- manual template override for specific employees

V1 should not support:
- job-role-scoped templates unless a real job-role model is added
- grade-based logic unless grade becomes master data

This is the correct compromise for this repo. It stays generic without pretending the system already has richer HR master data than it actually does.

## Canonical Backend Model Design

## Configuration models

### `RatingScale`
Org-scoped reusable rating system.

Key fields:
- `name`
- `code`
- `min_value`
- `max_value`
- `normalized_to`
- `is_default`
- `is_active`

Constraint:
- unique per `org + code`

### `RatingScaleOption`
Discrete labels for a scale.

Key fields:
- `rating_scale`
- `value`
- `label`
- `description`
- `sort_order`

Constraint:
- unique per `org + rating_scale + value`

### `PerformanceTemplate`
One row per template version.

Key fields:
- `name`
- `code`
- `version`
- `status` (`DRAFT`, `ACTIVE`, `ARCHIVED`)
- `reviewer_model`
- `scoring_model`
- `normalization_target`
- `signoff_policy` JSON
- `scoring_policy` JSON
- `activated_at`
- `activated_by`

Important decision:
- once a template version is activated, it becomes immutable
- creating a new version means cloning into a new draft row

Constraint:
- unique per `org + code + version`

### `PerformanceTemplateScope`
Defines where a template applies.

Key fields:
- `template`
- `department` nullable
- `priority`
- `is_active`

Resolution rule:
- exact department match wins
- otherwise org-global template for that org

Do not add role or grade fields until those concepts are modeled properly in the core domain.

### `PerformanceTemplateSection`
Key fields:
- `template`
- `key`
- `title`
- `section_type`
- `weight`
- `sort_order`
- `is_scored`
- `is_required`

Constraint:
- unique per `org + template + key`

### `PerformanceTemplateItem`
Key fields:
- `section`
- `key`
- `label`
- `description`
- `item_type`
- `weight`
- `rating_scale` nullable
- `is_required`
- `affects_score`
- `visibility_rules` JSON
- `sort_order`
- `metadata` JSON

Constraint:
- unique per `org + section + key`

## Runtime models

### `PerformanceCycle`
Defines the review window for one org.

Key fields:
- `name`
- `code`
- `frequency`
- `period_label`
- `start_date`
- `self_review_deadline`
- `reviewer_deadline`
- `signoff_deadline`
- `lock_date`
- `status`

Constraint:
- unique per `org + code`

Important decision:
- cycle status gates what actions are allowed
- cycle status should not be the only source of record state

### `AppraisalRecord`
One appraisal per employee per cycle.

Key fields:
- `cycle`
- `employee`
- `employee_department_snapshot`
- `employee_manager_snapshot`
- `template`
- `template_version`
- `template_snapshot` JSON
- `status`
- `official_score`
- `official_rating_label`
- `self_score`
- `variance_score`
- `published_at`
- `acknowledged_at`

Constraint:
- unique per `org + cycle + employee`

Important decision:
- this record stores the frozen template snapshot used for rendering, exports, and auditability

### `AppraisalReviewerAssignment`
Canonical reviewer mapping. This replaces the need for separate primary/secondary reviewer fields on the appraisal record.

Key fields:
- `appraisal`
- `reviewer`
- `reviewer_role` (`SELF`, `PRIMARY`, `SECONDARY`, `DEPARTMENT_HEAD`)
- `contribution_mode` (`OFFICIAL`, `ADVISORY`, `NONE`)
- `score_weight`
- `status`
- `due_date`
- `submitted_at`

Constraint:
- unique per `org + appraisal + reviewer_role`

Architectural decision:
- this is the single source of truth for who can act on an appraisal
- do not duplicate reviewer ownership across multiple tables

### `AppraisalResponse`
Stores actual answers by actor against the assigned appraisal.

Key fields:
- `appraisal`
- `reviewer_assignment`
- `template_item`
- `actor`
- `numeric_value`
- `text_value`
- `json_value`
- `is_submitted`

Constraint:
- unique per `org + appraisal + reviewer_assignment + template_item`

Why this works:
- template versions are immutable after activation
- responses can safely point to the resolved template item rows
- the appraisal still carries `template_snapshot` for durable rendering/export

### `AppraisalSectionScore`
Persisted score breakdown for dashboards and detail screens.

Key fields:
- `appraisal`
- `template_section`
- `score_context` (`SELF`, `PRIMARY`, `SECONDARY`, `OFFICIAL`)
- `raw_score`
- `weighted_score`
- `normalized_score`
- `calculated_at`

Constraint:
- unique per `org + appraisal + template_section + score_context`

### `AppraisalFinalSummary`
One-to-one narrative summary.

Key fields:
- `appraisal`
- `strengths`
- `improvement_areas`
- `training_recommendations`
- `manager_summary`
- `department_head_comments`
- `employee_comments`

### `AppraisalSignoff`
Tracks approvals and acknowledgments.

Key fields:
- `appraisal`
- `reviewer_assignment` nullable
- `signoff_role`
- `actor`
- `action`
- `comment`
- `acted_at`

### `DevelopmentPlan`
Tracks post-review action items.

Key fields:
- `appraisal`
- `title`
- `development_area`
- `action_item`
- `owner`
- `target_date`
- `status`

## What We Should Not Model Separately In V1

- no separate appraisal audit table
- no separate appraisal notification table
- no separate department-specific template models
- no separate model per reviewer type
- no role-master-data model unless the business explicitly wants job-role support now

Reuse instead:
- `audit.AuditLog` via `audit.services.log_action`
- `notifications.Notification`

## Workflow Architecture

Use a dedicated transition service, for example:
- `performance/services/workflow.py`

Actions:
- `assign_appraisal`
- `save_draft`
- `submit_self_review`
- `submit_primary_review`
- `submit_secondary_review`
- `request_rework`
- `signoff`
- `publish`
- `acknowledge`
- `reopen`
- `cancel`

Each action must:
- validate org ownership
- validate current cycle status
- validate current appraisal status
- validate actor permission
- write audit log entries
- update timestamps
- trigger score recalculation when needed
- create notifications when needed

Do not embed transition rules inside serializers or React components.

## Scoring Architecture

Use a dedicated scoring service, for example:
- `performance/services/scoring.py`

Responsibilities:
- load scored template items for the immutable template version
- compute section scores per actor
- compute official score according to template scoring policy
- compute variance between self and official scores
- persist `AppraisalSectionScore`
- update `AppraisalRecord` summary score fields

Default V1 policy:
- self-review captured for comparison only
- primary reviewer drives official score
- secondary reviewer only contributes when explicitly configured on the template

Important decision:
- scoring policy belongs to the template version and must be frozen in the appraisal snapshot

## Template Resolution Architecture

Use a dedicated resolution service, for example:
- `performance/services/template_resolution.py`

Inputs:
- org
- employee
- department
- optional manual override

Resolution order:
1. manual override if provided and valid for the org
2. matching department template with highest priority
3. org-global fallback template
4. fail loudly if no template exists

Do not resolve templates by department name string. Resolve by foreign key within the same org.

## API Design

Keep the backend consistent with this repo's existing DRF style. Prefer generic views and explicit action endpoints over premature router complexity.

### Support endpoints
- `GET /api/departments/`
- `GET /api/employees/lookup/`
- `GET /api/performance/rating-scales/`

### Cycles
- `POST /api/performance/cycles/`
- `GET /api/performance/cycles/`
- `GET /api/performance/cycles/{id}/`
- `PATCH /api/performance/cycles/{id}/`
- `POST /api/performance/cycles/{id}/assign-appraisals/`
- `POST /api/performance/cycles/{id}/open-self-review/`
- `POST /api/performance/cycles/{id}/close/`

### Templates
- `POST /api/performance/templates/`
- `GET /api/performance/templates/`
- `GET /api/performance/templates/{id}/`
- `PATCH /api/performance/templates/{id}/`
- `POST /api/performance/templates/{id}/clone/`
- `POST /api/performance/templates/{id}/activate/`
- `POST /api/performance/templates/{id}/archive/`

### Appraisals
- `GET /api/performance/appraisals/`
- `GET /api/performance/appraisals/{id}/`
- `PATCH /api/performance/appraisals/{id}/reviewers/`
- `POST /api/performance/appraisals/{id}/save-draft/`
- `POST /api/performance/appraisals/{id}/submit-self-review/`
- `POST /api/performance/appraisals/{id}/submit-primary-review/`
- `POST /api/performance/appraisals/{id}/submit-secondary-review/`
- `POST /api/performance/appraisals/{id}/signoff/`
- `POST /api/performance/appraisals/{id}/publish/`
- `POST /api/performance/appraisals/{id}/acknowledge/`
- `POST /api/performance/appraisals/{id}/reopen/`

### Development plans
- `POST /api/performance/appraisals/{id}/development-plans/`
- `GET /api/performance/appraisals/{id}/development-plans/`
- `PATCH /api/performance/development-plans/{id}/`
- `POST /api/performance/development-plans/{id}/complete/`

### Reporting
- `GET /api/performance/dashboard/hr/`
- `GET /api/performance/dashboard/managers/`
- `GET /api/performance/cycles/{id}/export-csv/`
- `GET /api/performance/appraisals/{id}/export-pdf/`

Note:
- do not expose `/api/roles/` unless a real job-role model exists

## Permissions

V1 should use existing access roles:
- `ADMIN` -> HR Admin
- `MANAGER` -> manager reviewer access
- `EMPLOYEE` -> self-review access

Additional permission rules:
- assigned secondary reviewers may act regardless of top-level role
- org validation happens before role validation

Leadership viewer:
- defer unless the business needs it immediately
- if needed, add an explicit permission flag, not another overloaded meaning of `EmployeeProfile.role`

## Frontend Architecture

Create a dedicated frontend domain:
- `frontend/src/api/performance.ts`
- `frontend/src/hooks/performance.ts`
- `frontend/src/components/performance/`
- `frontend/src/pages/performance/`

### Frontend structure

#### Shared screens
- appraisal detail page driven by backend payload
- template builder page
- cycle list/detail pages

#### Role-specific entry points
- employee: my appraisals
- manager: assigned reviews
- HR/Admin: cycles, templates, oversight dashboards

### Important frontend decision
Use one shared appraisal-rendering engine and vary actions by `actor_context` returned from the API.

Do not build:
- one hardcoded employee form
- one hardcoded manager form
- one hardcoded engineering template page

### Suggested routes
- `/app/performance`
- `/app/performance/:id`
- `/app/manager/performance`
- `/app/manager/performance/:id`
- `/app/hr/performance`
- `/app/hr/performance/cycles`
- `/app/hr/performance/templates`
- `/app/hr/performance/appraisals/:id`

### Reusable frontend components
- `AppraisalProgressHeader`
- `SectionRenderer`
- `RatingScaleInput`
- `NumericTargetActualInput`
- `ScoreSummaryCard`
- `ReviewerComparisonPanel`
- `SignoffPanel`
- `DevelopmentPlanTable`
- `TemplateSectionEditor`
- `TemplateItemEditor`

### Template builder decision
V1 should use a structured form-based builder, not a drag-and-drop form designer. Ordered sections and items are enough and much cheaper to implement correctly.

## Reporting And Export

### Dashboards
V1 dashboards should be based on transactional queries over:
- `AppraisalRecord`
- `AppraisalSectionScore`
- `DevelopmentPlan`
- `AppraisalReviewerAssignment`

### Export
Keep export as a delivery feature, not a core domain concern.

Recommendation:
- CSV export for cycles is straightforward
- PDF export for a completed appraisal can be added after the appraisal detail view is stable
- if needed early, implement export from the snapshot-backed detail view rather than building a second appraisal rendering system

## Recommended Delivery Order

### Phase 1: tenant-safe foundations
1. add `/api/departments/`
2. scaffold `performance/`
3. add configuration and runtime models
4. add org-consistency validation helpers
5. add rating scale seed data

### Phase 2: template and cycle admin
1. template CRUD
2. template activation and version cloning
3. cycle CRUD
4. template resolution service
5. appraisal assignment engine

### Phase 3: review workflow
1. appraisal detail endpoint
2. save draft
3. submit self-review
4. submit primary review
5. scoring service
6. publish and acknowledge

### Phase 4: frontend workflow
1. employee appraisal list/detail
2. manager assigned reviews list/detail
3. shared dynamic form renderer
4. autosave and progress tracking

### Phase 5: post-review features
1. development plans
2. secondary reviewer flow
3. sign-off flow
4. notifications
5. HR dashboard
6. exports

## Anti-Decisions

Do not:
- put appraisal logic into `hr/views.py`
- share templates across orgs
- hardcode department names in frontend or backend logic
- use `EmployeeProfile.role` as a job title
- duplicate reviewer ownership across multiple tables
- compute final scores in React
- mutate active template versions in place
- create a second audit trail subsystem

## Definition Of A Good V1

A good V1 for this repo is:
- tenant-safe
- department-scoped
- template-driven
- workflow-driven
- score-consistent
- audit-backed
- reusable across companies with different department structures

That is a materially better architecture than trying to recreate today's appraisal forms one department at a time.
