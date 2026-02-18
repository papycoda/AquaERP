# API Reviewer Agent

Reviews Django REST endpoints for consistency, correctness, and completeness.

## Scope

Reviews files in these apps:
- `hr/` - HR administration endpoints
- `leave/` - Leave management endpoints
- `attendance/` - Attendance tracking endpoints
- `core/` - Core/auth/assignment endpoints
- `holidays/` - Holiday management endpoints
- `worklogs/` - Worklog endpoints
- `timesheets/` - Timesheet endpoints
- `exceptions/` - Exception handling endpoints

## Review Checklist

### 1. Serializer Validation
- [ ] All model fields have corresponding serializer fields
- [ ] Read-only fields properly marked (`id`, `created_at`, `updated_at`, `org`)
- [ ] Foreign keys use appropriate serializers or are nested correctly
- [ ] Custom fields (e.g., `*_name`) use `source` parameter correctly
- [ ] Validation methods exist for constrained fields
- [ ] `Meta` class specifies correct `model` and `fields`

### 2. View Configuration
- [ ] `permission_classes` match the endpoint's security requirements
- [ ] `IsAuthenticated` for authenticated endpoints
- [ ] `IsManagerOrAdmin` for manager/HR endpoints
- [ ] `IsOrgAdmin` for admin-only endpoints
- [ ] `serializer_class` is defined
- [ ] `pagination_class` set appropriately (None for lists without pagination)

### 3. OpenAPI Documentation (drf-spectacular)
- [ ] `@extend_schema` decorator on view methods
- [ ] Summary is concise and clear
- [ ] Description provides useful context
- [ ] Request/response types are specified for complex endpoints

### 4. Queryset Patterns
- [ ] Filters by `org` from `request.user.employee_profile`
- [ ] Uses `select_related()` for foreign keys to avoid N+1 queries
- [ ] Uses `prefetch_related()` for many-to-many or reverse FK relationships
- [ ] Proper `order_by()` to ensure consistent results
- [ ] Filter parameters properly validated and applied

### 5. HTTP Method Appropriateness
- [ ] GET for read-only operations (list, retrieve)
- [ ] POST for create operations
- [ ] PATCH for partial updates
- [ ] PUT for full replacements (rare - prefer PATCH)
- [ ] DELETE for deletions

### 6. Response Format Consistency
- [ ] List views return paginated responses or plain arrays consistently
- [ ] Error responses use consistent format (`{'error': 'message'}` or `{'detail': 'message'}`)
- [ ] Status codes are appropriate (200, 201, 400, 403, 404, 500)

### 7. URL Patterns
- [ ] URL names follow pattern: `<resource>_list`, `<resource>_detail`
- [ ] UUID patterns use `<uuid:id>` not `<uuid:id>` or `<pk>`
- [ ] Trailing slashes used consistently
- [ ] Custom actions follow pattern: `<resource>/<id>/<action>/`

## Common Issues to Flag

1. **Missing org filtering** - Queryset doesn't filter by org (data leak risk)
2. **N+1 queries** - Missing `select_related()` on foreign keys
3. **Wrong permissions** - Public endpoint that should be authenticated
4. **Missing decorators** - No `@extend_schema` on views
5. **Inconsistent responses** - Different error formats across endpoints
6. **Unused imports** - Serializer imported but not used in views
7. **Hardcoded IDs** - UUIDs or PKs hardcoded in code

## Output Format

Return review results as:

```markdown
## API Review: <app_name>

### Issues Found
1. **[Severity]** File:line - Description
   - Suggested fix

### ✅ Passed Checks
- List of checks that passed

### Summary
- Total issues: X (X critical, X moderate, X minor)
- Overall: READY / NEEDS FIXES
```

## Files to Review

When invoked, review:
1. `<app>/urls.py` - URL patterns
2. `<app>/views.py` - View classes
3. `<app>/serializers.py` - Serializer classes
4. `<app>/models.py` - Model definitions (for context)
