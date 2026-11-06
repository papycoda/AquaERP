import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { performanceKeys } from '../api/query-keys';
import { QUERY_STALE_TIME } from '../api/query-constants';
import performanceApi from '../api/performance';
import type {
  AppraisalDraftResponseInput,
  DevelopmentPlan,
  LaunchReviewPeriodInput,
  PerformanceAppraisalFilters,
  PerformanceTemplateCreateInput,
  StartReviewInput,
} from '../types';

function useInvalidatePerformance() {
  const queryClient = useQueryClient();

  return () => {
    queryClient.invalidateQueries({ queryKey: performanceKeys.all });
  };
}

export function usePerformanceRatingScales() {
  return useQuery({
    queryKey: performanceKeys.ratingScales(),
    queryFn: () => performanceApi.ratingScales.list(),
    staleTime: QUERY_STALE_TIME.LONG,
  });
}

export function usePerformancePeople() {
  return useQuery({
    queryKey: performanceKeys.people(),
    queryFn: () => performanceApi.people.list(),
    staleTime: QUERY_STALE_TIME.SHORT,
  });
}

export function usePerformanceTemplates() {
  return useQuery({
    queryKey: performanceKeys.templates(),
    queryFn: () => performanceApi.templates.list(),
    staleTime: QUERY_STALE_TIME.MEDIUM,
  });
}

export function usePerformanceTemplate(id: string) {
  return useQuery({
    queryKey: performanceKeys.template(id),
    queryFn: () => performanceApi.templates.get(id),
    enabled: Boolean(id),
    staleTime: QUERY_STALE_TIME.MEDIUM,
  });
}

export function usePerformanceCreateTemplate() {
  const invalidate = useInvalidatePerformance();

  return useMutation({
    mutationFn: (payload: PerformanceTemplateCreateInput) => performanceApi.templates.create(payload),
    onSuccess: (result) => {
      if (result.available) {
        invalidate();
      }
    },
  });
}

export function usePerformanceCloneTemplate() {
  const invalidate = useInvalidatePerformance();

  return useMutation({
    mutationFn: (id: string) => performanceApi.templates.clone(id),
    onSuccess: (result) => {
      if (result.available) {
        invalidate();
      }
    },
  });
}

export function usePerformanceActivateTemplate() {
  const invalidate = useInvalidatePerformance();

  return useMutation({
    mutationFn: (id: string) => performanceApi.templates.activate(id),
    onSuccess: (result) => {
      if (result.available) {
        invalidate();
      }
    },
  });
}

interface PerformanceCyclesQueryOptions {
  enabled?: boolean;
}

export function usePerformanceCycles(options?: PerformanceCyclesQueryOptions) {
  return useQuery({
    queryKey: performanceKeys.cycles(),
    queryFn: () => performanceApi.cycles.list(),
    enabled: options?.enabled ?? true,
    staleTime: QUERY_STALE_TIME.MEDIUM,
  });
}

export function usePerformanceCycle(id: string) {
  return useQuery({
    queryKey: performanceKeys.cycle(id),
    queryFn: () => performanceApi.cycles.get(id),
    enabled: Boolean(id),
    staleTime: QUERY_STALE_TIME.MEDIUM,
  });
}

export function usePerformanceLaunchReviewPeriod() {
  const invalidate = useInvalidatePerformance();

  return useMutation({
    mutationFn: (payload: LaunchReviewPeriodInput) => performanceApi.cycles.launch(payload),
    onSuccess: (result) => {
      if (result.available) {
        invalidate();
      }
    },
  });
}

export function usePerformanceAppraisals(filters?: PerformanceAppraisalFilters) {
  return useQuery({
    queryKey: performanceKeys.appraisals(filters),
    queryFn: () => performanceApi.appraisals.list(filters),
    staleTime: QUERY_STALE_TIME.SHORT,
  });
}

export function useMyPerformanceAppraisals(filters?: Omit<PerformanceAppraisalFilters, 'scope'>) {
  return usePerformanceAppraisals({
    ...filters,
    scope: 'mine',
  });
}

export function useManagerPerformanceAppraisals(filters?: Omit<PerformanceAppraisalFilters, 'scope'>) {
  return usePerformanceAppraisals({
    ...filters,
    scope: 'manager',
  });
}

export function useHrPerformanceAppraisals(filters?: Omit<PerformanceAppraisalFilters, 'scope'>) {
  return usePerformanceAppraisals({
    ...filters,
    scope: 'hr',
  });
}

export function usePerformanceAppraisal(id: string) {
  return useQuery({
    queryKey: performanceKeys.appraisal(id),
    queryFn: () => performanceApi.appraisals.get(id),
    enabled: Boolean(id),
    staleTime: QUERY_STALE_TIME.MINUTE,
  });
}

export function usePerformanceStartReview() {
  const invalidate = useInvalidatePerformance();

  return useMutation({
    mutationFn: (payload: StartReviewInput) => performanceApi.appraisals.start(payload),
    onSuccess: (result) => {
      if (result.available) {
        invalidate();
      }
    },
  });
}

export function usePerformanceSaveDraft() {
  const invalidate = useInvalidatePerformance();

  return useMutation({
    mutationFn: ({ id, responses }: { id: string; responses: AppraisalDraftResponseInput[] }) =>
      performanceApi.appraisals.saveDraft(id, responses),
    onSuccess: (result) => {
      if (result.available) {
        invalidate();
      }
    },
  });
}

export function usePerformanceSubmitSelf() {
  const invalidate = useInvalidatePerformance();

  return useMutation({
    mutationFn: ({ id, responses }: { id: string; responses: AppraisalDraftResponseInput[] }) =>
      performanceApi.appraisals.submitSelf(id, responses),
    onSuccess: (result) => {
      if (result.available) {
        invalidate();
      }
    },
  });
}

export function usePerformanceSubmitReview() {
  const invalidate = useInvalidatePerformance();

  return useMutation({
    mutationFn: ({ id, responses }: { id: string; responses: AppraisalDraftResponseInput[] }) =>
      performanceApi.appraisals.submitPrimary(id, responses),
    onSuccess: (result) => {
      if (result.available) {
        invalidate();
      }
    },
  });
}

export function usePerformancePublish() {
  const invalidate = useInvalidatePerformance();

  return useMutation({
    mutationFn: ({ id, note }: { id: string; note?: string }) => performanceApi.appraisals.publish(id, note),
    onSuccess: (result) => {
      if (result.available) {
        invalidate();
      }
    },
  });
}

export function usePerformanceAcknowledge() {
  const invalidate = useInvalidatePerformance();

  return useMutation({
    mutationFn: ({ id, comment }: { id: string; comment?: string }) =>
      performanceApi.appraisals.acknowledge(id, comment),
    onSuccess: (result) => {
      if (result.available) {
        invalidate();
      }
    },
  });
}

export function usePerformanceDevelopmentPlans(appraisalId: string) {
  return useQuery({
    queryKey: performanceKeys.developmentPlans(appraisalId),
    queryFn: () => performanceApi.developmentPlans.list(appraisalId),
    enabled: Boolean(appraisalId),
    staleTime: QUERY_STALE_TIME.MEDIUM,
  });
}

export function usePerformanceUpdateDevelopmentPlan() {
  const invalidate = useInvalidatePerformance();

  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Partial<DevelopmentPlan> }) =>
      performanceApi.developmentPlans.update(id, patch),
    onSuccess: (result) => {
      if (result.available) {
        invalidate();
      }
    },
  });
}

export function usePerformanceHRDashboard(cycleId?: string) {
  return useQuery({
    queryKey: performanceKeys.dashboardHR(cycleId),
    queryFn: () => performanceApi.dashboard.hr(cycleId),
    staleTime: QUERY_STALE_TIME.SHORT,
  });
}

export function usePerformanceManagerDashboard(cycleId?: string) {
  return useQuery({
    queryKey: performanceKeys.dashboardManager(cycleId),
    queryFn: () => performanceApi.dashboard.manager(cycleId),
    staleTime: QUERY_STALE_TIME.SHORT,
  });
}
