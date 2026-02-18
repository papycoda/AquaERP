---
name: create-react-page
description: Scaffold a new React page component with routing and lazy loading
disable-model-invocation: true
---

# Create React Page

Creates a new page component following AquaERP frontend patterns.

## What This Skill Does

Scaffolds a new React page by generating:
1. **Page component** in `frontend/src/pages/<category>/<PageName>.tsx`
2. **Export** in `frontend/src/pages/<category>/index.ts`
3. **Lazy-loaded route** in `frontend/src/App.tsx`
4. **TypeScript types** in `frontend/src/types/index.ts` (if needed)

## Information Needed

Ask the user for:

1. **Category** - Which section?
   - `employee` - Employee self-service pages
   - `manager` - Manager oversight pages
   - `hr` - HR administration pages
2. **Page name** - PascalCase (e.g., "LeaveBalancesPage", "TeamDashboardPage")
3. **Route path** - URL path (e.g., "leave/balances", "team/dashboard")
4. **Authentication** - Required role:
   - Employee (default ProtectedRoute)
   - Manager (ManagerRoute)
   - HR Admin (HRRoute)
5. **Data needs** - What data does this page need?
   - API endpoints to call
   - TanStack Query hooks to create/use
   - Forms or lists needed

## Code Patterns to Follow

### Page Component Pattern
```tsx
/**
 * Page Description (what it does, who it's for)
 */

import { useNavigate } from 'react-router-dom';
import { useSomeData } from '../../hooks';
import { Card, NotAvailableBanner, Skeleton } from '../../components/common';

export function PageNamePage() {
  const navigate = useNavigate();
  const data = useSomeData();

  if (data.isLoading) {
    return <Skeleton className="h-64" />;
  }

  if (data.error) {
    return <div>Error loading data</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Page Title</h1>
        <p className="text-gray-500">Page description</p>
      </div>

      {/* Page content */}
    </div>
  );
}
```

### Index Export Pattern
Add to `frontend/src/pages/<category>/index.ts`:
```tsx
export { PageNamePage } from './PageNamePage';
```

### App.tsx Route Pattern

1. Add lazy import at top:
```tsx
const PageNamePageLazy = lazy(() => import('./pages/category').then(m => ({ default: m.PageNamePage })));
```

2. Add route in the appropriate section:
```tsx
<Route
  path="category/route-path"
  element={
    <ProtectionRoute>
      <Suspense fallback={<PageLoader />}>
        <PageNamePageLazy />
      </Suspense>
    </ProtectionRoute>
  }
/>
```

### Hook Pattern (if creating new API hook)

Add to `frontend/src/hooks/queries.ts`:
```tsx
export function useCustomData() {
  return useQuery({
    queryKey: queryKeys.customData,
    queryFn: () => customApi.getData(),
    staleTime: 5 * 60 * 1000
  });
}
```

Add to `frontend/src/api/query-keys.ts`:
```tsx
export const queryKeys = {
  // ...
  customData: ['custom-data'] as const,
};
```

### Common Components

- `Card` - Bordered content card with title/subtitle
- `StatCard` - Metric display card with icon and color
- `NotAvailableBanner` - Shows when endpoint is 404/501
- `Skeleton` - Loading placeholder
- `Button` - Primary/secondary action buttons

### Tailwind Classes Used

- Spacing: `space-y-6`, `gap-4`, `p-6`, `mx-4`
- Typography: `text-2xl font-bold`, `text-gray-500`, `text-sm`
- Grid: `grid grid-cols-2 gap-4`
- Borders: `border border-slate-200 rounded-xl`

## After Creating Files

1. Build the frontend: `cd frontend && npm run build`
2. Check TypeScript: `cd frontend && npm run type-check`
3. Test the route in browser at `http://localhost:3000/app/category/route-path`
