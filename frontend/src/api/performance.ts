import type { AxiosError } from 'axios';
import api from './client';
import type {
  ApiError,
  AppraisalDetailResponse,
  AppraisalDraftResponseInput,
  DevelopmentPlan,
  HRPerformanceDashboardData,
  ManagerPerformanceDashboardData,
  PerformanceActionResponse,
  PerformanceAppraisalFilters,
  PerformanceCycle,
  PerformancePersonReview,
  PerformanceTemplate,
  PerformanceTemplateCreateInput,
  RatingScale,
  AppraisalRecord,
  StartReviewInput,
  LaunchReviewPeriodInput,
  LaunchReviewPeriodResult,
} from '../types';

type PaginatedResponse<T> = {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
};

type QueryValue = string | number | boolean | null | undefined;
export type EndpointSource = 'api' | 'mock' | 'unavailable';

export interface EndpointResult<T> {
  available: boolean;
  data: T | null;
  source: EndpointSource;
}

type PerformanceMockApi = typeof import('./performanceMock')['performanceMockApi'];
const PERFORMANCE_MOCK_STORAGE_KEY = 'aquaerp_performance_mock';

function unwrapList<T>(payload: T[] | PaginatedResponse<T>): T[] {
  return Array.isArray(payload) ? payload : payload.results;
}

function buildQuery(params?: Record<string, QueryValue>): string {
  if (!params) return '';
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') {
      return;
    }
    search.set(key, String(value));
  });
  const query = search.toString();
  return query ? `?${query}` : '';
}

export function isPerformanceEndpointNotAvailable(error: unknown): boolean {
  const err = error as AxiosError<ApiError>;
  return err.response?.status === 404 || err.response?.status === 501;
}

async function fetchIfAvailable<T>(request: () => Promise<T>): Promise<EndpointResult<T>> {
  try {
    const data = await request();
    return {
      available: true,
      data,
      source: 'api',
    };
  } catch (error) {
    if (isPerformanceEndpointNotAvailable(error)) {
      return {
        available: false,
        data: null,
        source: 'unavailable',
      };
    }
    throw error;
  }
}

async function resolvePerformanceRequest<T>(
  request: () => Promise<T>,
  mockRequest: (mockApi: PerformanceMockApi) => Promise<T>,
): Promise<EndpointResult<T>> {
  if (import.meta.env.DEV && isPerformanceMockModeEnabled()) {
    const { performanceMockApi } = await import('./performanceMock');
    return {
      available: true,
      data: await mockRequest(performanceMockApi),
      source: 'mock',
    };
  }

  return fetchIfAvailable(request);
}

function isPerformanceMockModeEnabled(): boolean {
  if (!import.meta.env.DEV) {
    return false;
  }

  const envEnabled = import.meta.env.VITE_ENABLE_PERFORMANCE_MOCKS === 'true';
  const storageEnabled =
    typeof window !== 'undefined' &&
    window.localStorage.getItem(PERFORMANCE_MOCK_STORAGE_KEY) === 'true';

  return envEnabled || storageEnabled;
}

export const performanceApi = {
  people: {
    list: async () =>
      fetchIfAvailable(() =>
        api
          .get<PerformancePersonReview[] | PaginatedResponse<PerformancePersonReview>>('/performance/people/')
          .then((response) => unwrapList(response.data)),
      ),
  },

  ratingScales: {
    list: async () =>
      resolvePerformanceRequest(
        () =>
        api
          .get<RatingScale[] | PaginatedResponse<RatingScale>>('/performance/rating-scales/')
          .then((response) => unwrapList(response.data)),
        (mockApi) => mockApi.ratingScales.list(),
      ),
  },

  templates: {
    list: async () =>
      resolvePerformanceRequest(
        () =>
        api
          .get<PerformanceTemplate[] | PaginatedResponse<PerformanceTemplate>>('/performance/templates/')
          .then((response) => unwrapList(response.data)),
        (mockApi) => mockApi.templates.list(),
      ),

    get: async (id: string) =>
      resolvePerformanceRequest(
        () => api.get<PerformanceTemplate>(`/performance/templates/${id}/`).then((response) => response.data),
        (mockApi) => mockApi.templates.get(id),
      ),

    create: async (payload: PerformanceTemplateCreateInput) =>
      resolvePerformanceRequest(
        () => api.post<PerformanceTemplate>('/performance/templates/', payload).then((response) => response.data),
        (mockApi) => mockApi.templates.create(payload),
      ),

    clone: async (id: string) =>
      resolvePerformanceRequest(
        () =>
        api
          .post<PerformanceTemplate>(`/performance/templates/${id}/clone/`, {})
          .then((response) => response.data),
        (mockApi) => mockApi.templates.clone(id),
      ),

    activate: async (id: string) =>
      resolvePerformanceRequest(
        () =>
        api
          .post<PerformanceActionResponse>(`/performance/templates/${id}/activate/`, {})
          .then((response) => response.data),
        (mockApi) => mockApi.templates.activate(id),
      ),
  },

  cycles: {
    list: async () =>
      resolvePerformanceRequest(
        () =>
        api
          .get<PerformanceCycle[] | PaginatedResponse<PerformanceCycle>>('/performance/cycles/')
          .then((response) => unwrapList(response.data)),
        (mockApi) => mockApi.cycles.list(),
      ),

    get: async (id: string) =>
      resolvePerformanceRequest(
        () => api.get<PerformanceCycle>(`/performance/cycles/${id}/`).then((response) => response.data),
        (mockApi) => mockApi.cycles.get(id),
      ),

    launch: async (payload: LaunchReviewPeriodInput) =>
      fetchIfAvailable(() =>
        api.post<LaunchReviewPeriodResult>('/performance/cycles/launch/', payload).then((response) => response.data),
      ),
  },

  appraisals: {
    list: async (filters?: PerformanceAppraisalFilters) =>
      resolvePerformanceRequest(
        () =>
        api
          .get<AppraisalRecord[] | PaginatedResponse<AppraisalRecord>>(
            `/performance/appraisals/${buildQuery({
              cycle_id: filters?.cycle_id,
              status: filters?.status,
              scope: filters?.scope,
              reviewer_role: filters?.reviewer_role,
              search: filters?.search,
            })}`,
          )
          .then((response) => unwrapList(response.data)),
        (mockApi) => mockApi.appraisals.list(filters),
      ),

    get: async (id: string) =>
      resolvePerformanceRequest(
        () => api.get<AppraisalDetailResponse>(`/performance/appraisals/${id}/`).then((response) => response.data),
        (mockApi) => mockApi.appraisals.get(id),
      ),

    start: async (payload: StartReviewInput) =>
      fetchIfAvailable(() =>
        api.post<AppraisalRecord>('/performance/appraisals/start/', payload).then((response) => response.data),
      ),

    saveDraft: async (id: string, responses: AppraisalDraftResponseInput[]) =>
      resolvePerformanceRequest(
        () =>
        api
          .post<PerformanceActionResponse>(`/performance/appraisals/${id}/save-draft/`, { responses })
          .then((response) => response.data),
        (mockApi) => mockApi.appraisals.saveDraft(id, responses),
      ),

    submitSelf: async (id: string, responses: AppraisalDraftResponseInput[]) =>
      resolvePerformanceRequest(
        () =>
        api
          .post<PerformanceActionResponse>(`/performance/appraisals/${id}/submit-self/`, { responses })
          .then((response) => response.data),
        (mockApi) => mockApi.appraisals.submitSelf(id, responses),
      ),

    submitPrimary: async (id: string, responses: AppraisalDraftResponseInput[]) =>
      resolvePerformanceRequest(
        () =>
        api
          .post<PerformanceActionResponse>(`/performance/appraisals/${id}/submit-primary/`, { responses })
          .then((response) => response.data),
        (mockApi) => mockApi.appraisals.submitPrimary(id, responses),
      ),

    publish: async (id: string, note?: string) =>
      resolvePerformanceRequest(
        () =>
        api
          .post<PerformanceActionResponse>(
            `/performance/appraisals/${id}/publish/`,
            note ? { note } : {},
          )
          .then((response) => response.data),
        (mockApi) => mockApi.appraisals.publish(id, note),
      ),

    acknowledge: async (id: string, comment?: string) =>
      resolvePerformanceRequest(
        () =>
        api
          .post<PerformanceActionResponse>(
            `/performance/appraisals/${id}/acknowledge/`,
            comment ? { comment } : {},
          )
          .then((response) => response.data),
        (mockApi) => mockApi.appraisals.acknowledge(id, comment),
      ),
  },

  developmentPlans: {
    list: async (appraisalId: string) =>
      resolvePerformanceRequest(
        () =>
        api
          .get<DevelopmentPlan[] | PaginatedResponse<DevelopmentPlan>>(
            `/performance/appraisals/${appraisalId}/development-plans/`,
          )
          .then((response) => unwrapList(response.data)),
        (mockApi) => mockApi.developmentPlans.list(appraisalId),
      ),

    update: async (
      id: string,
      patch: Partial<Pick<DevelopmentPlan, 'status' | 'title' | 'development_area' | 'action_item' | 'target_date'>>,
    ) =>
      resolvePerformanceRequest(
        () =>
        api
          .patch<DevelopmentPlan>(`/performance/development-plans/${id}/`, patch)
          .then((response) => response.data),
        (mockApi) => mockApi.developmentPlans.update(id, patch),
      ),
  },

  dashboard: {
    hr: async (cycleId?: string) =>
      resolvePerformanceRequest(
        () =>
        api
          .get<HRPerformanceDashboardData>(
            `/performance/dashboard/hr/${buildQuery({ cycle_id: cycleId })}`,
          )
          .then((response) => response.data),
        (mockApi) => mockApi.dashboard.hr(cycleId),
      ),

    manager: async (cycleId?: string) =>
      resolvePerformanceRequest(
        () =>
        api
          .get<ManagerPerformanceDashboardData>(
            `/performance/dashboard/managers/${buildQuery({ cycle_id: cycleId })}`,
          )
          .then((response) => response.data),
        (mockApi) => mockApi.dashboard.manager(cycleId),
      ),
  },
};

export default performanceApi;
