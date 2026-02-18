/**
 * HR Assignment Management Hooks
 *
 * React Query hooks for managing HR assignments (employee-to-client/project mappings).
 * These hooks provide CRUD operations and the ability to end active assignments.
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../api/client';
import type {
  Assignment,
  AssignmentCreateInput,
  AssignmentUpdateInput,
  AssignmentEndInput,
  PaginatedResponse
} from '../types';

// Base path for HR assignment endpoints
const BASE_PATH = '/hr/work/assignments';

/**
 * Assignment Filters Interface
 */
export interface AssignmentFilters {
  employee_id?: string;
  client_id?: string;
  project_id?: string;
  is_active?: boolean;
  search?: string;
  page?: number;
  page_size?: number;
}

/**
 * Build query string from filters object
 */
function buildQueryString(params: AssignmentFilters): string {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '') {
      searchParams.set(key, String(value));
    }
  });
  const query = searchParams.toString();
  return query ? `?${query}` : '';
}

/**
 * Query hook for listing assignments with optional filters
 *
 * @param filters - Optional filters for employee_id, client_id, project_id, is_active, search
 * @returns Paginated response of assignments
 *
 * @example
 * const { data, isLoading, error } = useHrAssignments({ is_active: true });
 * const { data, isLoading } = useHrAssignments({ employee_id: 'abc-123' });
 */
export function useHrAssignments(filters?: AssignmentFilters) {
  const queryString = filters ? buildQueryString(filters) : '';

  return useQuery({
    queryKey: ['hr', 'assignments', filters ?? 'all'],
    queryFn: async () => {
      const response = await api.get<PaginatedResponse<Assignment>>(`${BASE_PATH}/${queryString}`);
      return response.data;
    },
    staleTime: 2 * 60 * 1000 // 2 minutes
  });
}

/**
 * Mutation hook for creating a new assignment
 *
 * Invalidates the hr assignments queries on success for fresh data.
 *
 * @example
 * const createMutation = useHrCreateAssignment();
 * createMutation.mutate({ legal_entity: '1', client: '2', project: '3', policy: 'STRICT_SITE' });
 */
export function useHrCreateAssignment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: AssignmentCreateInput) => {
      const response = await api.post<Assignment>(BASE_PATH, data);
      return response.data;
    },
    onSuccess: () => {
      // Invalidate all assignment queries
      queryClient.invalidateQueries({ queryKey: ['hr', 'assignments'] });
      // Also invalidate the active assignments query
      queryClient.invalidateQueries({ queryKey: ['assignments', 'active'] });
    }
  });
}

/**
 * Mutation hook for updating an existing assignment
 *
 * Takes an object with id and the fields to update.
 * Invalidates queries on success for fresh data.
 *
 * @example
 * const updateMutation = useHrUpdateAssignment();
 * updateMutation.mutate({ id: 'abc-123', end_date: '2024-12-31' });
 */
export function useHrUpdateAssignment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, ...data }: AssignmentUpdateInput & { id: string }) => {
      const response = await api.patch<Assignment>(`${BASE_PATH}/${id}/`, data);
      return response.data;
    },
    onSuccess: () => {
      // Invalidate all assignment queries
      queryClient.invalidateQueries({ queryKey: ['hr', 'assignments'] });
      queryClient.invalidateQueries({ queryKey: ['assignments'] });
    }
  });
}

/**
 * Mutation hook for ending an active assignment
 *
 * Takes id, optional end_date, and optional reason.
 * Invalidates queries on success for fresh data.
 *
 * @example
 * const endMutation = useHrEndAssignment();
 * endMutation.mutate({ id: 'abc-123', reason: 'Project completed' });
 */
export function useHrEndAssignment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, end_date, reason }: AssignmentEndInput) => {
      const payload: { end_date?: string; reason?: string } = {};
      if (end_date !== undefined) payload.end_date = end_date;
      if (reason !== undefined) payload.reason = reason;

      const response = await api.post<Assignment>(`${BASE_PATH}/${id}/end/`, payload);
      return response.data;
    },
    onSuccess: () => {
      // Invalidate all assignment queries
      queryClient.invalidateQueries({ queryKey: ['hr', 'assignments'] });
      queryClient.invalidateQueries({ queryKey: ['assignments'] });
    }
  });
}

/**
 * Mutation hook for deleting an assignment
 *
 * Invalidates queries on success for fresh data.
 *
 * @example
 * const deleteMutation = useHrDeleteAssignment();
 * deleteMutation.mutate('abc-123');
 */
export function useHrDeleteAssignment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const response = await api.delete<{ ok?: boolean }>(`${BASE_PATH}/${id}/`);
      return response.data;
    },
    onSuccess: () => {
      // Invalidate all assignment queries
      queryClient.invalidateQueries({ queryKey: ['hr', 'assignments'] });
      queryClient.invalidateQueries({ queryKey: ['assignments'] });
    }
  });
}
