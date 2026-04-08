import { PerformanceAppraisalListPage } from './PerformanceAppraisalListPage';

export function ManagerPerformanceListPage() {
  return (
    <PerformanceAppraisalListPage
      variant="manager"
      title="Team Reviews"
      description="Review direct reports, complete manager assessments, and keep cycle deadlines on track."
      detailBasePath="/app/manager/performance"
    />
  );
}
