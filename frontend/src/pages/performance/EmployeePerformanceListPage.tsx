import { PerformanceAppraisalListPage } from './PerformanceAppraisalListPage';

export function EmployeePerformanceListPage() {
  return (
    <PerformanceAppraisalListPage
      variant="employee"
      title="My Performance"
      description="Track your review cycles, complete self-assessments, and follow sign-off progress."
      detailBasePath="/app/performance"
    />
  );
}
