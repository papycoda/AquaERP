/**
 * HR Assignment Management Hooks
 *
 * React Query hooks for managing HR assignments (employee-to-client/project mappings).
 * These hooks provide CRUD operations and the ability to end active assignments.
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { opsApi } from '../api/ops';
import { queryKeys } from '../api/query-keys';
import { QUERY_STALE_TIME } from '../api/query-constants';
import type {
  AssignmentCreateInput,
  AssignmentUpdateInput,
  AssignmentEndInput
} from '../types';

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
  return useQuery({
    queryKey: queryKeys.hrAssignments(filters),
    queryFn: async () => {
      const result = await opsApi.hr.listAssignments(filters);
      return result.available ? result.data : { count: 0, next: null, previous: null, results: [] };
    },
    staleTime: QUERY_STALE_TIME.SHORT,
  });
}

/**
 * Mutation hook for creating a new assignment
 *
 * Invalidates the hr assignments queries on success for fresh data.
 *
 * @example
 * const createMutation = useHrCreateAssignment();
 * createMutation.mutate({ employee: 'emp-id', legal_entity: '1', client: '2', project: '3', policy: 'STRICT_SITE' });
 */
export function useHrCreateAssignment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: AssignmentCreateInput) => {
      const result = await opsApi.hr.createAssignment(data);
      return result.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.hrAssignments() });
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
      const result = await opsApi.hr.updateAssignment(id, data);
      return result.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.hrAssignments() });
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
      const result = await opsApi.hr.endAssignment(id, end_date, reason);
      return result.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.hrAssignments() });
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
      const result = await opsApi.hr.deleteAssignment(id);
      return result.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.hrAssignments() });
      queryClient.invalidateQueries({ queryKey: ['assignments'] });
    }
  });
}

/**
 * Mutation hook for bulk creating assignments for multiple employees
 *
 * Takes employee_ids, client_id, project_id and optional assignment details.
 * Invalidates queries on success for fresh data.
 *
 * @example
 * const bulkMutation = useHrBulkCreateAssignments();
 * bulkMutation.mutate({ employee_ids: ['id1', 'id2'], client_id: 'abc', project_id: 'xyz' });
 */
export function useHrBulkCreateAssignments() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: {
      employee_ids: string[];
      client_id: string;
      project_id: string;
      site_id?: string;
      work_area?: string;
      start_date?: string;
      end_date?: string;
      policy?: 'CAPTURE_ONLY' | 'STRICT_SITE' | 'ADHOC';
    }) => {
      const result = await opsApi.hr.createBulkAssignments(data);
      return result.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.hrAssignments() });
      queryClient.invalidateQueries({ queryKey: ['assignments', 'active'] });
    }
  });
}
