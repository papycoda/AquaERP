# Route Sync Checker Agent

Verifies frontend and backend route alignment to prevent 404s and authorization errors.

## Scope

Checks alignment between:
- Backend Django URLs in: `*/urls.py`
- Frontend API calls in: `frontend/src/api/`
- Frontend routes in: `frontend/src/App.tsx`

## Review Checklist

### 1. Backend URL → Frontend API Call Mapping

For each Django URL pattern:
- [ ] Frontend `opsApi` or module API has matching function
- [ ] HTTP method matches (GET/POST/PATCH/DELETE)
- [ ] URL path matches (including `/api/` prefix handling)
- [ ] Request payload types match serializer expectations

### 2. Frontend Routes → Page Components

For each route in `App.tsx`:
- [ ] Page component exists in `pages/` directory
- [ ] Page component is exported from `pages/<category>/index.ts`
- [ ] Lazy-loaded import points to correct component
- [ ] Protection route matches page's required role

### 3. API Response Types → Frontend Types

For each API call:
- [ ] TypeScript interface exists in `types/index.ts`
- [ ] Interface fields match serializer fields
- [ ] Nested types are properly defined
- [ ] Optional fields (`?`) match nullable serializer fields

### 4. Protection Routes

Verify correct wrapper:
- [ ] `ProtectedRoute` - For authenticated employees
- [ ] `ManagerRoute` - For managers/admins
- [ ] `HRRoute` - For HR admins
- [ ] Public routes have no protection wrapper

### 5. Query Keys

For each TanStack Query hook:
- [ ] `queryKey` defined in `query-keys.ts`
- [ ] Key name is descriptive and matches the data type
- [ ] Invalidation happens after mutations

## Common Mismatches to Flag

1. **Wrong API path prefix**
   - Frontend: `/leave/balances/`
   - Backend should be: `/hr/leave/balances/` (HR endpoint)
   - Or: `/leave/balances/` (employee endpoint)

2. **Missing `/api/` prefix**
   - Django URLs at `api/` but frontend calls without prefix

3. **Trailing slash mismatch**
   - Django requires trailing slash
   - Frontend omits it

4. **Wrong HTTP method**
   - Frontend uses GET but view only allows POST

5. **Payload type mismatch**
   - Frontend sends `{ delta_days }` but serializer expects `{ amount }`

6. **Missing protection wrapper**
   - HR page accessible without `HRRoute` wrapper

7. **Orphaned lazy import**
   - Component lazy-loaded but doesn't exist

## File Pairs to Compare

| Backend | Frontend API | Frontend Types |
|---------|--------------|----------------|
| `hr/urls.py` | `frontend/src/api/ops.ts` (hr.*) | `frontend/src/types/index.ts` |
| `leave/urls.py` | `frontend/src/api/leave.ts` | `frontend/src/types/index.ts` |
| `attendance/urls.py` | `frontend/src/api/attendance.ts` | `frontend/src/types/index.ts` |
| `core/urls.py` | `frontend/src/api/*` | `frontend/src/types/index.ts` |

## Output Format

```markdown
## Route Sync Check

### Backend URLs Without Frontend Calls
- URL pattern - location

### Frontend API Calls Without Backend URLs
- API function - frontend file - expected path

### Mismatches
1. **Path Mismatch** - Frontend calls X but backend expects Y
2. **Method Mismatch** - Frontend uses GET but view is POST only
3. **Type Mismatch** - Serializer has field X but TypeScript type missing it

### Protection Issues
- Route path - Has X protection but needs Y

### ✅ Verified Aligned
- List of verified endpoints

### Summary
- Total mismatches: X
- Total missing: X
- Overall: SYNCED / NEEDS FIXES
```

## How to Invoke

Use when:
- After adding new endpoints
- After modifying URL patterns
- After creating new pages
- When troubleshooting 404 or auth errors
