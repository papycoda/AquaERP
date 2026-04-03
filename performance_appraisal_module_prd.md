# PRD: Performance Tracking and Appraisal Module

## 1. Overview
This module will let the company run structured employee performance reviews inside the ERP instead of relying on spreadsheets or static forms. The module should support quarterly appraisal cycles, role-based appraisal templates, self-assessment, manager assessment, optional secondary reviewers, final sign-off, development planning, and reporting.

The sample forms show a strong common pattern:
- a quarterly review cycle
- employee metadata
- a 1-5 rating scale
- self-rating and reviewer rating
- role-specific competency or KPI sections
- final assessment bands
- strengths, weaknesses, training recommendations, and departmental comments
- sign-off fields

They also show important differences:
- some roles are competency-heavy, like Engineering and DevOps
- some roles are KPI and outcome-heavy, like PM and Product Designer
- some roles need multiple reviewers, like Product Designer and PM
- scoring logic is inconsistent across forms and needs normalization

This PRD proposes one configurable module that supports all of those patterns.

## 2. Problem Statement
Current appraisal forms are hard to manage at scale because they are static, difficult to track, inconsistent across roles, and not audit-friendly. HR and department heads need a system that is easy to configure, easy to complete, and easy to report on.

The ERP should provide a single source of truth for performance reviews, reduce manual follow-up, standardize scoring, and make development actions visible after the review.

## 3. Goals
Build a performance appraisal module that:
- supports quarterly, biannual, or annual cycles
- supports different templates by role, department, or grade
- supports self-assessment and manager assessment
- supports optional secondary reviewers for selected roles
- supports weighted sections and configurable scoring rules
- stores strengths, weaknesses, and development actions
- supports approval, acknowledgment, and audit trail
- provides dashboards for HR, leadership, and managers

## 4. Non-Goals for V1
These can come later:
- full 360-degree peer review
- compensation and bonus calculation automation
- performance improvement plan workflow with legal policy enforcement
- continuous feedback wall or social recognition feed
- advanced succession planning and talent matrixing

## 5. Users
### HR Admin
Creates cycles, templates, rating scales, rules, deadlines, and reports.

### Department Head
Reviews manager submissions, adds recommendations, participates in calibration, and signs off where needed.

### Manager / Primary Reviewer
Completes the main appraisal for direct reports.

### Secondary Reviewer
Used only for some templates or roles, for example Product Lead or Design Lead.

### Employee / Appraisee
Completes self-assessment, views final result, acknowledges the review, and sees development actions.

### Leadership / Executive Viewer
Views aggregate dashboards and trends.

## 6. Key Product Decision
The module should be **template-driven and workflow-driven**, not form-image driven.

That means the ERP should not try to recreate each uploaded form pixel for pixel. Instead, it should convert the forms into reusable digital template blocks:
- sections
- questions or criteria
- rating inputs
- comments
- summary areas
- reviewer assignments
- sign-off steps

This will scale much better and will still allow export to PDF if needed.

## 7. Functional Requirements

### 7.1 Cycle Management
HR Admin can:
- create an appraisal cycle
- define cycle name, period, start date, due dates, lock date, and status
- choose frequency: quarterly, half-yearly, annual, ad hoc
- assign employees individually, by department, by grade, or by role
- reopen a cycle for selected employees if needed

Cycle statuses:
- Draft
- Scheduled
- Open for Self Review
- Open for Reviewer Assessment
- Calibration
- Awaiting Sign-off
- Closed
- Archived

### 7.2 Template Builder
HR Admin can create and version templates.

A template contains:
- template name
- role or department applicability
- review frequency
- reviewer model
- section list
- question list
- scoring rules
- rating scale
- summary fields
- sign-off requirements

The system should support multiple templates such as:
- Engineering
- Mobile Engineer
- DevOps
- Product Manager
- Product Designer
- Content Manager
- People and Culture Manager
- Sales and Partnerships
- Operations Manager
- Customer Success Manager

### 7.3 Section Types
A template can contain sections such as:
- Competencies
- KPIs / Objectives
- Role Knowledge
- Collaboration
- Innovation
- Leadership
- Development Needs
- Final Reviewer Summary

Each section should support a configurable weight.

### 7.4 Question / Criterion Types
The module should support these item types:
- rating item on a 1-5 scale
- text response
- long comment
- numeric KPI target vs actual
- yes/no
- multi-select
- file attachment

Each item should support:
- label
- description
- help text
- required or optional
- visibility by role
- weight
- reviewer applicability

### 7.5 Reviewer Models
The forms show that not all roles use only one manager. V1 should support:
- Self + Primary Reviewer
- Self + Primary Reviewer + Secondary Reviewer
- Reviewer-only

Examples:
- Standard staff: Self + Manager
- PM: Self + Product Lead
- Product Designer: Self + Design Lead + Product Lead

System behavior:
- self-rating is always visible
- primary reviewer gives official score
- secondary reviewer can either give advisory input or score-contributing input
- HR config decides whether secondary scores affect final score

### 7.6 Scoring Engine
The current forms use the same 1-5 rating scale but inconsistent total-score bands. V1 should normalize this.

Recommended scoring model:
- each rating item is scored 1 to 5
- item score rolls into section average
- section average is multiplied by section weight
- final weighted score is normalized to either:
  - 1.00 to 5.00, or
  - 0 to 100

Recommended final rating bands for normalized 0 to 100 score:
- 90 to 100 = Outstanding
- 75 to 89 = Exceeds Expectations
- 60 to 74 = Meets Expectations
- 40 to 59 = Needs Improvement
- Below 40 = Poor

Recommended rule:
- self-rating does not affect the official final score by default
- official final score is based on reviewer score only
- self vs reviewer variance should be tracked separately

Why this matters: the uploaded forms have different numbers of criteria, so fixed raw-score bands will create unfair results unless the score is normalized.

### 7.7 Final Summary Area
Every appraisal should capture:
- total score
- final rating
- major strengths
- major weaknesses / improvement areas
- suggested training or development programs
- departmental head comments / recommendations
- employee acknowledgment
- reviewer sign-off
- department head sign-off if applicable

### 7.8 Development Plan
After the review, the system should allow creation of a development plan with:
- development area
- action item
- owner
- due date
- status
- optional linked training

This should remain visible after the cycle closes.

### 7.9 Notifications and Reminders
The system should send reminders for:
- cycle opened
- self-review due soon
- reviewer assessment due soon
- overdue submission
- sign-off pending
- review completed
- development plan due

Delivery channels can be in-app and email in V1.

### 7.10 Dashboard and Reporting
#### HR Dashboard
- cycle completion rate
- overdue reviews
- rating distribution by department and role
- top and bottom scoring sections
- self vs reviewer variance trends
- employees without development plans
- template usage

#### Manager Dashboard
- direct reports pending self-review
- direct reports pending manager review
- completed reviews
- average ratings by team
- employees needing action

#### Leadership Dashboard
- overall rating distribution
- department comparisons
- performance trend over cycles
- high performers and at-risk performers
- training need themes

## 8. Workflow
### Standard Review Flow
1. HR creates cycle
2. HR assigns templates and reviewers
3. Employee completes self-assessment
4. Primary reviewer completes assessment
5. Optional secondary reviewer contributes input
6. Department head reviews and comments where required
7. Calibration or moderation happens if enabled
8. Final score is published
9. Employee acknowledges review
10. Development plan is created and tracked

### Calibration
Calibration should be optional in V1 but the data model should support it.

Calibration needs:
- provisional score vs final score
- reason for score override
- who approved the override
- timestamped audit record

## 9. Permissions
### HR Admin
Full access to cycles, templates, reporting, overrides, reopen, and exports.

### Department Head
Can view reviews in owned departments, comment, recommend, and sign off where configured.

### Manager
Can assess only assigned direct reports.

### Secondary Reviewer
Can assess only assigned records and only fields allowed by the template.

### Employee
Can view and edit only own self-assessment before submission deadline and can view final result after publication.

### Leadership Viewer
Read-only access to aggregate dashboards only.

## 10. Data Model
Core entities:
- PerformanceCycle
- PerformanceTemplate
- TemplateSection
- TemplateItem
- RatingScale
- ReviewerScheme
- AppraisalRecord
- ReviewerAssignment
- AppraisalResponse
- SectionScore
- FinalScore
- DevelopmentPlan
- CommentThread
- AuditLog
- Attachment

Important fields for AppraisalRecord:
- employee
- cycle
- template_version
- primary_reviewer
- secondary_reviewer optional
- status
- self_submitted_at
- reviewer_submitted_at
- final_published_at
- final_score
- final_rating
- acknowledged_at

## 11. Audit and Compliance
The system must keep a full audit trail for:
- template version used
- every score change
- every comment edit
- submission times
- reviewer reassignment
- reopened reviews
- final approval and publishing

This is important because appraisal outcomes can affect promotion, remediation, and managerial decisions.

## 12. UX Requirements
The current forms are dense and spreadsheet-like. The ERP should be cleaner.

Recommended UX:
- one section at a time
- sticky progress indicator
- clear rating scale labels on screen
- expandable guidance text
- save draft anytime
- compare self-rating and reviewer rating side by side after submission
- role-aware visibility of fields
- mobile-friendly read mode, desktop-first edit mode

## 13. Edge Cases
The module should handle:
- employee joins mid-cycle
- employee exits before cycle closes
- employee changes manager during cycle
- role changes and template reassignment
- reviewer unavailable or replaced
- self-review not submitted by deadline
- reopened review after closure
- multiple reviewers with conflicting scores
- imported historical appraisals

## 14. Migration Strategy from Current Forms
### Phase 1
Digitize the shared common structure used in all forms.

### Phase 2
Create role templates for the current departments.

### Phase 3
Standardize scoring and final rating bands.

### Phase 4
Add development plan tracking and dashboards.

### Phase 5
Add calibration and optional multi-reviewer weighting.

## 15. Recommended V1 Scope
For a practical first release, build this first:
- cycle management
- template builder
- self + manager review flow
- optional second reviewer on selected templates
- weighted section scoring
- strengths, weaknesses, training recommendations
- sign-off and acknowledgment
- basic HR and manager dashboards
- PDF export of completed appraisal
- audit trail

## 16. Product Risks
### Risk: inconsistent templates across departments
Mitigation: force all templates to use a shared scoring engine and rating scale.

### Risk: too many subjective questions
Mitigation: allow departments to mix competency ratings with measurable KPI rows.

### Risk: managers delay reviews
Mitigation: deadlines, reminders, escalation, and dashboard visibility.

### Risk: confusion where multiple reviewers exist
Mitigation: define official reviewer, advisory reviewer, and score contribution rules per template.

## 17. Open Questions to Resolve Before Build
1. Should self-rating affect the final score at all, or be visible only for comparison?
2. Should department heads always sign off, or only for some grades or roles?
3. Do you want forced distribution or calibration rules?
4. Should appraisal results link to promotion, salary review, or bonus later?
5. Do you want review comments to remain editable after employee acknowledgment?
6. Should employees be able to challenge or appeal a final rating?
7. Should the module support quarterly goals check-ins outside the formal appraisal?

## 18. My Recommendation
Based on the forms you shared, the best product design is a **hybrid appraisal system**:
- role-based templates
- common 1-5 rating engine
- weighted sections
- self vs reviewer comparison
- optional multi-reviewer setup for special roles
- standardized final score normalization
- mandatory strengths, gaps, and development actions

That gives you flexibility without turning the module into a messy custom-form builder for every team.

## 19. Suggested Next Deliverables
After this PRD, the next best artifacts are:
1. a user flow document
2. a database schema
3. API endpoints
4. a manager and employee UI wireframe
5. a role-template matrix for all departments

## 20. Build-Ready Data Model
Below is the recommended first-pass schema for implementation.

### 20.1 Core Tables

#### employees
Represents the employee being reviewed.

Key fields:
- id
- employee_number
- first_name
- last_name
- email
- department_id
- role_id
- manager_id
- employment_status
- date_joined
- date_exited nullable

#### departments
- id
- name
- code
- head_employee_id nullable

#### roles
- id
- name
- code
- department_id nullable
- job_family nullable
- grade nullable

#### performance_cycles
- id
- name
- code
- frequency enum: quarterly, biannual, annual, adhoc
- period_label e.g. Q1 2026
- start_date
- self_review_deadline
- reviewer_deadline
- signoff_deadline
- lock_date nullable
- status enum: draft, scheduled, self_review, reviewer_review, calibration, signoff, closed, archived
- created_by
- created_at
- updated_at

#### performance_templates
- id
- name
- code
- description
- applies_to_scope enum: role, department, grade, custom
- reviewer_model enum: self_primary, self_primary_secondary, reviewer_only
- scoring_model enum: weighted_average, weighted_sum
- normalized_to enum: five_point, hundred_point
- status enum: draft, active, inactive
- version
- parent_template_id nullable
- created_by
- created_at
- updated_at

#### performance_template_assignments
Maps template applicability.

- id
- template_id
- department_id nullable
- role_id nullable
- grade nullable
- employment_type nullable

#### template_sections
- id
- template_id
- title
- description nullable
- section_type enum: competency, kpi, goal, leadership, development, summary, signoff
- weight decimal(5,2)
- sort_order
- is_scored boolean
- is_required boolean

#### template_items
- id
- section_id
- label
- description nullable
- item_type enum: rating, text, long_text, numeric_target_actual, yes_no, multi_select, attachment
- weight decimal(5,2)
- rating_scale_id nullable
- is_required boolean
- visible_to_self boolean
- visible_to_primary boolean
- visible_to_secondary boolean
- visible_to_hr boolean
- affects_score boolean
- sort_order
- metadata json nullable

#### rating_scales
- id
- name
- min_value
- max_value
- normalized_to enum: five_point, hundred_point
- description nullable

#### rating_scale_options
- id
- rating_scale_id
- value
- label
- description nullable

Example default options:
- 1 Poor
- 2 Needs Improvement
- 3 Meets Expectations
- 4 Exceeds Expectations
- 5 Outstanding

#### appraisal_records
One row per employee per cycle.

- id
- cycle_id
- employee_id
- template_id
- template_version
- department_id snapshot
- role_id snapshot
- status enum: draft, self_in_progress, self_submitted, primary_in_progress, primary_submitted, secondary_in_progress, secondary_submitted, awaiting_signoff, completed, published, acknowledged, reopened, cancelled
- primary_reviewer_id nullable
- secondary_reviewer_id nullable
- department_head_reviewer_id nullable
- score_mode enum: reviewer_only, reviewer_plus_secondary, custom
- official_score decimal(8,2) nullable
- official_rating_label nullable
- self_score decimal(8,2) nullable
- variance_score decimal(8,2) nullable
- published_at nullable
- acknowledged_at nullable
- created_at
- updated_at

#### reviewer_assignments
Supports more than one reviewer cleanly.

- id
- appraisal_record_id
- reviewer_id
- reviewer_role enum: primary, secondary, department_head, calibration_panel
- score_contribution_mode enum: official, advisory, none
- score_weight decimal(5,2) nullable
- status enum: pending, in_progress, submitted, skipped
- due_date nullable
- submitted_at nullable

#### appraisal_responses
Stores actual answers.

- id
- appraisal_record_id
- template_item_id
- actor_type enum: self, primary, secondary, department_head, hr
- actor_id
- numeric_value nullable
- text_value nullable
- json_value nullable
- submitted boolean
- created_at
- updated_at

#### appraisal_section_scores
Stores computed section-level values.

- id
- appraisal_record_id
- section_id
- actor_type enum: self, primary, secondary, official
- raw_score decimal(8,2)
- weighted_score decimal(8,2)
- normalized_score decimal(8,2)
- calculated_at

#### appraisal_final_summaries
- id
- appraisal_record_id
- strengths text nullable
- improvement_areas text nullable
- training_recommendations text nullable
- manager_summary text nullable
- department_head_comments text nullable
- employee_comments text nullable
- hr_comments text nullable

#### development_plans
- id
- appraisal_record_id
- title
- development_area
- action_item
- owner_employee_id nullable
- target_date nullable
- status enum: open, in_progress, completed, cancelled
- linked_course_id nullable
- created_by
- created_at
- updated_at

#### appraisal_signoffs
- id
- appraisal_record_id
- signoff_role enum: employee, primary, secondary, department_head, hr
- signer_id
- action enum: approved, acknowledged, rejected, reopened
- comment nullable
- acted_at

#### appraisal_audit_logs
- id
- appraisal_record_id nullable
- entity_type
- entity_id
- action
- actor_id nullable
- actor_role nullable
- before_data json nullable
- after_data json nullable
- created_at

#### attachments
- id
- appraisal_record_id nullable
- appraisal_response_id nullable
- uploaded_by
- file_name
- file_url
- mime_type
- file_size
- created_at

## 21. Suggested Scoring Rules

### 21.1 Recommended Official Rule
Use this as the default:
- self assessment is captured and displayed
- self assessment does not affect official score
- primary reviewer provides the official score
- secondary reviewer contributes only if the template explicitly enables it

### 21.2 Recommended Formula
For each section:
- item_average = sum(item_score × item_weight) / sum(item_weight)
- section_weighted_score = item_average × section_weight

For final score:
- final_score = sum(section_weighted_scores) / sum(section_weights)

If normalized to 100:
- normalized_score = (final_score / 5) × 100

### 21.3 Recommended Final Bands
- 90 to 100 = Outstanding
- 75 to 89.99 = Exceeds Expectations
- 60 to 74.99 = Meets Expectations
- 40 to 59.99 = Needs Improvement
- below 40 = Poor

### 21.4 Variance Tracking
Track these values for reporting:
- self_total_score
- official_total_score
- self_vs_official_variance
- section_variance for each section

This helps HR identify inflation or under-confidence trends.

## 22. API Design
Assume REST for V1.

### 22.1 Admin / HR Endpoints
#### Cycles
- `POST /api/performance/cycles/`
- `GET /api/performance/cycles/`
- `GET /api/performance/cycles/{id}/`
- `PATCH /api/performance/cycles/{id}/`
- `POST /api/performance/cycles/{id}/publish/`
- `POST /api/performance/cycles/{id}/close/`
- `POST /api/performance/cycles/{id}/reopen/`

#### Templates
- `POST /api/performance/templates/`
- `GET /api/performance/templates/`
- `GET /api/performance/templates/{id}/`
- `PATCH /api/performance/templates/{id}/`
- `POST /api/performance/templates/{id}/clone/`
- `POST /api/performance/templates/{id}/activate/`
- `POST /api/performance/templates/{id}/archive/`

#### Template Sections and Items
- `POST /api/performance/templates/{id}/sections/`
- `PATCH /api/performance/sections/{id}/`
- `DELETE /api/performance/sections/{id}/`
- `POST /api/performance/sections/{id}/items/`
- `PATCH /api/performance/items/{id}/`
- `DELETE /api/performance/items/{id}/`

#### Assignments
- `POST /api/performance/cycles/{id}/assignments/`
- `POST /api/performance/cycles/{id}/bulk-assign/`
- `PATCH /api/performance/appraisals/{id}/reviewers/`

### 22.2 Employee Endpoints
- `GET /api/performance/my-appraisals/`
- `GET /api/performance/my-appraisals/{id}/`
- `POST /api/performance/my-appraisals/{id}/save-draft/`
- `POST /api/performance/my-appraisals/{id}/submit-self-review/`
- `POST /api/performance/my-appraisals/{id}/acknowledge/`

### 22.3 Reviewer Endpoints
- `GET /api/performance/reviewer/appraisals/`
- `GET /api/performance/reviewer/appraisals/{id}/`
- `POST /api/performance/reviewer/appraisals/{id}/save-draft/`
- `POST /api/performance/reviewer/appraisals/{id}/submit-review/`
- `POST /api/performance/reviewer/appraisals/{id}/request-rework/`

### 22.4 Signoff and Calibration
- `POST /api/performance/appraisals/{id}/signoff/`
- `POST /api/performance/appraisals/{id}/publish/`
- `POST /api/performance/appraisals/{id}/reopen/`
- `POST /api/performance/appraisals/{id}/override-score/`

### 22.5 Development Plans
- `POST /api/performance/appraisals/{id}/development-plans/`
- `GET /api/performance/appraisals/{id}/development-plans/`
- `PATCH /api/performance/development-plans/{id}/`
- `POST /api/performance/development-plans/{id}/complete/`

### 22.6 Dashboards
- `GET /api/performance/dashboard/hr/`
- `GET /api/performance/dashboard/managers/`
- `GET /api/performance/dashboard/leadership/`

### 22.7 Exports
- `GET /api/performance/appraisals/{id}/export-pdf/`
- `GET /api/performance/cycles/{id}/export-csv/`

## 23. Suggested API Payload Shapes

### 23.1 Create Cycle
```json
{
  "name": "Q1 2026 Performance Review",
  "code": "PERF-Q1-2026",
  "frequency": "quarterly",
  "period_label": "Q1 2026",
  "start_date": "2026-01-01",
  "self_review_deadline": "2026-04-05",
  "reviewer_deadline": "2026-04-12",
  "signoff_deadline": "2026-04-18"
}
```

### 23.2 Create Template
```json
{
  "name": "Engineering Quarterly Review",
  "code": "ENG-QTR-V1",
  "reviewer_model": "self_primary",
  "scoring_model": "weighted_average",
  "normalized_to": "hundred_point",
  "sections": [
    {
      "title": "Languages and Frameworks",
      "section_type": "competency",
      "weight": 25,
      "is_scored": true,
      "items": [
        {
          "label": "Understands core backend and frontend frameworks relevant to role",
          "item_type": "rating",
          "weight": 1,
          "is_required": true,
          "affects_score": true
        }
      ]
    }
  ]
}
```

### 23.3 Submit Self Review
```json
{
  "responses": [
    {
      "template_item_id": 501,
      "numeric_value": 4,
      "text_value": "I delivered the assigned features and improved API reliability this quarter."
    },
    {
      "template_item_id": 502,
      "numeric_value": 3,
      "text_value": "I need to improve test coverage and architecture communication."
    }
  ]
}
```

### 23.4 Submit Reviewer Review
```json
{
  "responses": [
    {
      "template_item_id": 501,
      "numeric_value": 4,
      "text_value": "Strong delivery and solid ownership."
    },
    {
      "template_item_id": 502,
      "numeric_value": 2,
      "text_value": "Needs stronger test discipline and earlier communication of risk."
    }
  ],
  "summary": {
    "strengths": "Ownership, timely delivery, collaboration",
    "improvement_areas": "Testing quality, communication of blockers",
    "training_recommendations": "Automated testing workshop",
    "manager_summary": "Solid quarter overall with clear growth areas."
  }
}
```

## 24. Suggested State Machine
Use explicit transitions so audit and permissions stay clean.

### 24.1 Appraisal Status Flow
- draft
- self_in_progress
- self_submitted
- primary_in_progress
- primary_submitted
- secondary_in_progress optional
- secondary_submitted optional
- awaiting_signoff
- completed
- published
- acknowledged

### 24.2 Allowed Transitions
- draft -> self_in_progress
- self_in_progress -> self_submitted
- self_submitted -> primary_in_progress
- primary_in_progress -> primary_submitted
- primary_submitted -> secondary_in_progress
- primary_submitted -> awaiting_signoff
- secondary_in_progress -> secondary_submitted
- secondary_submitted -> awaiting_signoff
- awaiting_signoff -> completed
- completed -> published
- published -> acknowledged
- any review state -> reopened by HR or authorized signoff user

## 25. Role Template Matrix from the Samples
This is the practical structure implied by the uploaded forms.

### Engineering
Template style: competency-heavy
Likely reviewer model: self + manager
Section examples:
- languages and frameworks
- database and datastore concepts
- testing and security
- collaboration and communication
- knowledge of company services

### Mobile Engineer
Template style: competency-heavy
Likely reviewer model: self + manager
Section examples:
- general skills
- languages and frameworks
- datastores and database concepts
- testing and security
- collaboration and communication

### DevOps
Template style: technical competency checklist
Likely reviewer model: self + manager
Section examples:
- cloud computing
- web server knowledge
- CI/CD
- containers and orchestration
- networking
- scripting and linux
- caching and observability

### Product Manager
Template style: KPI and delivery-oriented
Likely reviewer model: self + product lead
Section examples:
- milestone delivery
- stakeholder satisfaction
- team effectiveness and collaboration
- product documentation and communication
- business impact

### Product Designer
Template style: KPI plus dual reviewer
Likely reviewer model: self + design lead + product lead
Section examples:
- design system impact
- UX excellence
- handoff quality
- innovation
- stakeholder collaboration

### Content Manager
Template style: functional competency and execution
Likely reviewer model: self + manager
Section examples:
- content strategy and execution
- social media management
- company service knowledge
- collaboration and communication

### Creative Director
Template style: strategic creative leadership
Likely reviewer model: self + manager
Section examples:
- creative vision and brand strategy
- content development
- company service knowledge
- collaboration and leadership

### Operations Manager
Template style: outcome and process improvement
Likely reviewer model: self + manager
Section examples:
- team productivity and engagement
- cross departmental collaboration
- process improvement
- reporting and operational control

### People and Culture Manager
Template style: KPI-heavy HR outcomes
Likely reviewer model: self + manager or hr leadership
Section examples:
- recruitment and selection
- onboarding
- performance and development
- reward and recognition

### Sales and Partnerships
Template style: revenue and process performance
Likely reviewer model: self + manager
Section examples:
- sales performance
- CRM usage
- partnership performance
- pipeline management
- reporting and collaboration

### Customer Success Manager
Template style: customer outcome and retention
Likely reviewer model: self + manager
Section examples:
- client relationship and advocacy
- retention
- onboarding and support
- feedback and process improvement

## 26. Recommended Build Order
### Sprint 1
- core schema
- cycle creation
- template builder basics
- appraisal assignment
- self review UI and API

### Sprint 2
- manager review UI and API
- scoring engine
- final summary
- signoff flow
- PDF export

### Sprint 3
- secondary reviewer flow
- dashboards
- development plans
- reopen and override flow
- audit reporting

## 27. Recommended Technical Rules
- snapshot template version into each appraisal record at assignment time
- never calculate final score from live template after assignment
- never allow silent score override without audit log entry
- separate display status from submission timestamps
- support draft autosave for all actors
- keep scoring logic in one service layer, not spread across serializers or views
- make reviewer assignment generic so the same model can support future 360 review

## 28. Reframe for Implementation Agents
The remainder of this document is written as an **agent-ready build specification**. It is split into two implementation briefs:
- Backend/API Agent Spec
- Frontend Agent Spec

This module is **not limited to technical teams**. It must work for any existing department in the ERP. Departments, roles, employees, and managers are existing master data and must be selected from existing records, not typed manually.

Core design rule:
- appraisal templates are reusable and configurable
- departments are selected from the ERP department list
- roles are selected from the ERP role/job title list where available
- templates can be assigned to any department, not only Engineering, Product, or DevOps
- the UI must behave like a reusable form engine, not a one-off hardcoded screen

## 29. Backend/API Agent Spec

### 29.1 Objective
Build a reusable performance appraisal module for the ERP backend.

The backend must support:
- reusable appraisal cycles
- reusable templates
- reusable section and question definitions
- assignment of templates to existing departments, roles, grades, or employees
- self review, reviewer review, optional secondary review, signoff, publishing, and acknowledgment
- normalized scoring across templates with different question counts
- dashboards and exports
- full auditability

### 29.2 Important Product Rules
1. Do not hardcode templates for technical departments only.
2. Do not create a separate model per department.
3. Do not store department names as free text inside templates when an existing department record already exists.
4. Use the ERP's existing departments table as the source of truth.
5. Use the ERP's existing roles/job titles if present. If roles do not yet exist as a master table, leave role assignment optional and support department-level assignment first.
6. Templates must be reusable across departments and editable through configuration, not code changes.
7. Snapshot template structure at appraisal creation time so historical reviews do not change when templates are edited later.
8. Scoring must be computed through one service layer.

### 29.3 Existing ERP Integration Assumptions
Assume the ERP already has:
- departments
- employees
- managers/reporting lines
- authentication and authorization

Integrate with these existing entities instead of duplicating them.

Required foreign key integrations:
- appraisal employee -> employee.id
- appraisal primary reviewer -> employee.id
- appraisal secondary reviewer -> employee.id
- appraisal department snapshot -> department.id
- template assignment scope -> department.id and optionally role.id

### 29.4 Required Backend Deliverables
The backend agent should produce:
- Django models
- migrations
- admin configuration or internal management UI hooks
- DRF serializers
- DRF viewsets/endpoints
- permissions
- service layer for scoring and workflow transitions
- tests
- seed/default rating scale
- API documentation

### 29.5 Data Model Requirements
Use the schema in sections 20 to 24 as the foundation, with these clarifications.

#### Required Models
- PerformanceCycle
- PerformanceTemplate
- PerformanceTemplateScope
- PerformanceTemplateSection
- PerformanceTemplateItem
- RatingScale
- RatingScaleOption
- AppraisalRecord
- AppraisalReviewerAssignment
- AppraisalResponse
- AppraisalSectionScore
- AppraisalFinalSummary
- DevelopmentPlan
- AppraisalSignoff
- AppraisalAuditLog
- AppraisalAttachment

#### Required Relationships
- one cycle has many appraisal records
- one template has many sections
- one section has many items
- one appraisal record belongs to one employee and one cycle
- one appraisal record uses one template snapshot
- one appraisal record has many reviewer assignments
- one appraisal record has many responses
- one appraisal record has one final summary
- one appraisal record has many development plan rows

#### Template Scope
Use a dedicated scope model instead of hardcoding template ownership.

Example:
- template A applies to department Engineering
- template B applies to department Sales
- template C applies to department Operations and role Manager
- template D applies globally to all departments for probation review

Template scope fields:
- template_id
- department_id nullable
- role_id nullable
- grade nullable
- review_type nullable
- priority integer default 100

Selection rule:
- most specific template wins
- role + department match beats department-only match
- department-only match beats global match

### 29.6 Department Selection Requirement
The module must use an endpoint to read existing departments from the ERP.

Required endpoint:
- `GET /api/departments/`

Minimum department response shape:
```json
[
  {
    "id": 1,
    "name": "Engineering"
  },
  {
    "id": 2,
    "name": "Operations"
  }
]
```

If this endpoint already exists elsewhere in the ERP, reuse it. Do not recreate another departments API unless needed.

### 29.7 Template CRUD Requirements
#### Create Template
Backend must support creation of templates with:
- name
- code
- description
- reviewer model
- scoring model
- normalization target
- section list
- section items
- scope list
- signoff rules

#### Update Template
- allow update only while draft
- once active and used in live appraisals, create a new version instead of mutating historical structure

#### Clone Template
- allow cloning to create a new version or a department-specific variation

#### Activate Template
- only one active version per exact scope and review type combination if configured that way

### 29.8 Assignment Engine Requirements
The backend must support:
- bulk assignment of appraisals by cycle + department
- bulk assignment by selected employees
- automatic template resolution from department/role scope
- manual override of template per employee by HR admin
- automatic reviewer prefill from employee.manager_id where available
- manual reviewer override by HR admin

### 29.9 Workflow Rules
Implement a transition service, not inline serializer logic.

Required actions:
- open_self_review
- submit_self_review
- open_primary_review
- submit_primary_review
- open_secondary_review
- submit_secondary_review
- request_rework
- signoff
- publish
- acknowledge
- reopen
- cancel

Each action must:
- validate current state
- validate actor permission
- write audit log
- update timestamps
- trigger recalculation if needed

### 29.10 Scoring Service Requirements
Create a dedicated scoring service.

Inputs:
- appraisal record id
- template snapshot
- responses by actor
- scoring mode

Outputs:
- self score
- primary score
- secondary score nullable
- official section scores
- official final score
- official rating label
- self vs official variance

Rules:
- ignore non-scored items
- use section weights
- support missing optional items
- never include self score in official score unless template explicitly enables it
- if secondary reviewer is advisory, do not include in official score
- if secondary reviewer contributes, combine according to configured weight

Example supported scoring configuration:
```json
{
  "official_score_rule": {
    "primary_weight": 0.7,
    "secondary_weight": 0.3,
    "self_weight": 0
  }
}
```

### 29.11 API Endpoint Contract
The backend agent should implement these endpoint groups.

#### Cycles
- `POST /api/performance/cycles/`
- `GET /api/performance/cycles/`
- `GET /api/performance/cycles/{id}/`
- `PATCH /api/performance/cycles/{id}/`
- `POST /api/performance/cycles/{id}/assign-appraisals/`
- `POST /api/performance/cycles/{id}/open-self-review/`
- `POST /api/performance/cycles/{id}/close/`

#### Templates
- `POST /api/performance/templates/`
- `GET /api/performance/templates/`
- `GET /api/performance/templates/{id}/`
- `PATCH /api/performance/templates/{id}/`
- `POST /api/performance/templates/{id}/clone/`
- `POST /api/performance/templates/{id}/activate/`
- `POST /api/performance/templates/{id}/archive/`

#### Template Support Data
- `GET /api/performance/rating-scales/`
- `GET /api/departments/`
- `GET /api/roles/` optional if roles exist
- `GET /api/employees/` filtered lookup for reviewer/employee selection

#### Appraisals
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

#### Development Plans
- `POST /api/performance/appraisals/{id}/development-plans/`
- `GET /api/performance/appraisals/{id}/development-plans/`
- `PATCH /api/performance/development-plans/{id}/`
- `POST /api/performance/development-plans/{id}/complete/`

#### Dashboards
- `GET /api/performance/dashboard/hr/`
- `GET /api/performance/dashboard/managers/`
- `GET /api/performance/dashboard/leadership/`

#### Export
- `GET /api/performance/appraisals/{id}/export-pdf/`
- `GET /api/performance/cycles/{id}/export-csv/`

### 29.12 Permissions Matrix
#### HR Admin
- full CRUD on cycles and templates
- can assign appraisals
- can override reviewers
- can reopen and publish
- can view all appraisals and dashboards

#### Manager / Primary Reviewer
- can view assigned appraisals only
- can submit reviewer responses
- cannot edit template definitions

#### Secondary Reviewer
- can view assigned appraisals only
- can submit only their review payload

#### Employee
- can view own appraisal only
- can edit self review before submission deadline or before lock
- can acknowledge published appraisal

#### Leadership Viewer
- can view aggregate dashboards only
- cannot view detailed comments unless explicitly enabled

### 29.13 Validation Rules
The backend must enforce:
- cycle dates are chronological
- section weights sum to 100 where weighted scoring is enabled
- item weights in scored sections must be positive
- template must have at least one section
- scored section must have at least one scored item
- reviewer cannot review own appraisal unless explicitly allowed for self review only
- published appraisal cannot be edited except through reopen flow
- acknowledgment cannot happen before publish

### 29.14 Testing Requirements
Minimum backend tests:
- template creation
- template scope resolution by department
- appraisal assignment
- self review submission
- primary review submission
- secondary review submission
- score normalization
- status transition guardrails
- permission checks
- reopen flow
- audit log generation
- PDF export response

### 29.15 Acceptance Criteria for Backend Agent
Backend work is complete when:
1. HR can create a cycle and assign appraisals to employees using existing departments.
2. HR can create reusable templates and scope them to departments or roles.
3. Employees can complete self review.
4. Reviewers can complete assigned reviews.
5. Official score is calculated consistently for all templates.
6. Historical appraisals remain unchanged after template edits.
7. Dashboards return usable aggregate data.
8. All major actions are audited.

## 30. Frontend Agent Spec

### 30.1 Objective
Build a reusable frontend appraisal module that consumes the backend API and supports all departments through a configurable UI.

The frontend must not be built as a hardcoded Engineering/Product appraisal screen. It must behave like a generic template-driven review engine.

### 30.2 Frontend Principles
1. Build reusable components for cycle setup, template builder, appraisal form renderer, reviewer workflow, and dashboards.
2. Drive rendered appraisal forms from API template payloads.
3. Use existing department data from the ERP department endpoint.
4. Use select/dropdown components for department, role, reviewer, and employee selection.
5. Support long forms with autosave and progress indicators.
6. Show different actions depending on actor role and appraisal status.

### 30.3 Required Frontend Screens
#### HR/Admin Screens
1. Cycle List
2. Create/Edit Cycle
3. Template List
4. Template Builder
5. Appraisal Assignment Screen
6. Appraisal Record Detail
7. Dashboard Screen
8. Development Plan Detail

#### Employee Screens
1. My Appraisals List
2. Self Review Form
3. Published Review Detail
4. Development Plan View

#### Reviewer Screens
1. Assigned Reviews List
2. Reviewer Appraisal Form
3. Final Review Summary View

### 30.4 Required Reusable Components
The frontend agent must implement reusable components, not page-specific markup.

#### Form/Selection Components
- DepartmentSelect
- RoleSelect
- EmployeeLookupSelect
- ReviewerSelect
- RatingScaleInput
- NumericTargetActualInput
- LongTextInput
- SectionRenderer
- TemplatePreviewCard
- StatusBadge
- ScoreSummaryCard
- SignoffPanel
- DevelopmentPlanTable
- AuditTrailDrawer optional in V1

#### Layout Components
- AppraisalProgressHeader
- StickyActionBar
- CommentPanel
- ReviewerComparisonPanel
- EmptyState
- FilterBar

### 30.5 Department Selection Requirement
Where a department is needed, the UI must render a dropdown populated from existing departments.

Examples:
- template scope form
- cycle bulk assignment filters
- dashboard filters
- appraisal list filters

Do not use a free-text department input.

### 30.6 Template Builder UX Requirements
The template builder must let HR users:
- enter template metadata
- choose reviewer model
- select scope using existing departments and optional roles
- add sections
- add items within sections
- set section and item weights
- choose item type
- preview scoring impact
- reorder sections and items
- save draft
- activate version

Recommended template builder layout:
- left panel: template metadata and scope
- middle panel: section/item editor
- right panel: live preview

### 30.7 Dynamic Appraisal Form Renderer
The frontend must render appraisal forms from backend template data.

Rendering rules:
- each section renders based on section type
- each item renders by item_type
- scored items show rating input
- text items show textarea or text input
- hidden items do not render for unauthorized actors
- summary sections render as structured text blocks

### 30.8 Role-Aware Actions
The UI must show actor-specific actions.

Examples:
- employee sees Save Draft and Submit Self Review
- manager sees Save Draft and Submit Review
- secondary reviewer sees Submit Secondary Review
- HR sees Publish, Reopen, Change Reviewer
- employee sees Acknowledge only after publish

### 30.9 Frontend State Requirements
The frontend agent should manage:
- current appraisal payload
- current actor permissions
- unsaved changes state
- autosave state
- section completion state
- score preview where appropriate
- submission lock state

### 30.10 Frontend API Consumption Requirements
The frontend must consume the backend endpoints from section 29.11.

Required fetch flows:
- load departments for filters/selects
- load roles if endpoint exists
- load employees for reviewer/employee lookup
- load templates for admin management
- load appraisal detail for form rendering
- submit response payloads by actor
- load dashboards by filter selection

### 30.11 Frontend Validation Rules
At minimum validate:
- required fields before submit
- section/item weight totals in template builder
- due dates and date order in cycle form
- reviewer assignment completeness where reviewer model requires it
- development plan due date formatting

### 30.12 Frontend UX Requirements
- show save success and failure states clearly
- support long text responses without losing content
- warn before leaving with unsaved changes
- allow collapse/expand per section
- show progress count like 3 of 7 sections completed
- show score summary after reviewer submission where policy allows
- use responsive layout, but optimize for desktop first

### 30.13 Frontend Acceptance Criteria
Frontend work is complete when:
1. HR can create a cycle from the UI.
2. HR can create a reusable template from the UI using existing departments.
3. The appraisal form renders dynamically from template payloads.
4. Employees can complete and submit self reviews.
5. Reviewers can complete and submit assigned reviews.
6. HR can view dashboards and drill into records.
7. The same UI supports technical and non-technical department templates without code changes.

## 31. Suggested Payload Shape for Dynamic Form Rendering
The backend should return enough metadata for the frontend to render the form without hardcoding section rules.

Example appraisal detail response:
```json
{
  "id": 1001,
  "status": "self_in_progress",
  "actor_context": {
    "role": "employee",
    "can_save_draft": true,
    "can_submit": true,
    "can_signoff": false,
    "can_acknowledge": false
  },
  "employee": {
    "id": 10,
    "full_name": "John Doe",
    "department": {
      "id": 2,
      "name": "Operations"
    },
    "role": {
      "id": 5,
      "name": "Operations Manager"
    }
  },
  "template": {
    "id": 501,
    "name": "Operations Quarterly Review",
    "version": 2,
    "reviewer_model": "self_primary",
    "sections": [
      {
        "id": 1,
        "title": "Process Improvement",
        "section_type": "competency",
        "weight": 30,
        "is_scored": true,
        "items": [
          {
            "id": 101,
            "label": "Improves internal processes and operational flow",
            "item_type": "rating",
            "required": true,
            "affects_score": true,
            "rating_scale": {
              "min": 1,
              "max": 5,
              "options": [
                {"value": 1, "label": "Poor"},
                {"value": 2, "label": "Needs Improvement"},
                {"value": 3, "label": "Meets Expectations"},
                {"value": 4, "label": "Exceeds Expectations"},
                {"value": 5, "label": "Outstanding"}
              ]
            },
            "response": {
              "numeric_value": null,
              "text_value": ""
            }
          }
        ]
      }
    ]
  }
}
```

## 32. Implementation Constraints for Both Agents
- build for all departments, not just technical units
- treat departments as existing ERP master data
- keep templates reusable and configuration-driven
- keep workflow generic
- no hardcoded section names in frontend rendering logic
- no hardcoded template-to-department logic in frontend
- no raw SQL unless clearly needed for reporting optimization
- keep scoring logic centralized in backend service layer

## 33. Definition of Done for the Whole Module
The module is done for V1 when:
- HR can create reusable templates scoped to existing departments
- HR can run an appraisal cycle using those templates
- employees can complete self reviews
- reviewers can complete assessments
- official scores are calculated and published
- employees can acknowledge results
- development actions can be tracked
- dashboards work for HR and managers
- the same module supports any department without code duplication

## 34. Exact Instruction Block You Can Give a Coding Agent
Build a reusable performance appraisal module for our ERP. Do not hardcode this for technical teams. The module must work for any existing department in the system by selecting departments from the existing department master list. Use a template-driven architecture with reusable sections and items, dynamic form rendering, workflow states, normalized scoring, optional secondary reviewers, signoff, dashboards, and development plans. Backend should expose REST endpoints for cycles, templates, appraisals, reviews, dashboards, and exports. Frontend should provide reusable admin, employee, and reviewer screens using dynamic template payloads. Historical appraisals must snapshot template versions so later template edits do not affect old reviews. Use the detailed backend and frontend requirements in sections 29 to 33 as the implementation contract.

## 35. Best Next Step
The next best artifact is a **framework-specific engineering handoff**.
For your stack, that should be:
- Django models
- DRF serializers and viewsets
- permissions matrix mapped to code
- React page/component tree
- frontend API service layer
- JSON examples for every major endpoint

If we continue, the right next move is for me to turn this into:
1. a Django/DRF backend spec file for a coding agent
2. a React frontend spec file for a coding agent
3. optional task breakdown by tickets

