/**
 * HR Work Assignments Page
 */

import { useMemo, useState, useEffect } from 'react';
import {
  Card,
  Button,
  Input,
  Select,
  Modal,
  Drawer,
  Badge,
  Skeleton
} from '../../components/common';
import {
  useHrAssignments,
  useHrCreateAssignment,
  useHrUpdateAssignment,
  useHrEndAssignment,
  useHrDeleteAssignment
} from '../../hooks';
import { getApiError } from '../../api/client';
import { useToast } from '../../components/common/Toast';
import type { Assignment } from '../../types';

// Policy options for select dropdown
const POLICY_OPTIONS = [
  { value: 'CAPTURE_ONLY', label: 'Capture Only' },
  { value: 'STRICT_SITE', label: 'Strict Site' },
  { value: 'ADHOC', label: 'Adhoc' }
];

// Status filter options
const STATUS_OPTIONS = [
  { value: 'all', label: 'All Statuses' },
  { value: 'active', label: 'Active Only' },
  { value: 'inactive', label: 'Inactive Only' }
];

// Status badge component
function AssignmentStatusBadge({ isActive }: { isActive: boolean }) {
  return (
    <Badge variant={isActive ? 'aqua' : 'gray'}>
      {isActive ? 'Active' : 'Inactive'}
    </Badge>
  );
}

// Policy badge component
function PolicyBadge({ policy }: { policy: string }) {
  const variants: Record<string, 'blue' | 'green' | 'orange'> = {
    CAPTURE_ONLY: 'blue',
    STRICT_SITE: 'green',
    ADHOC: 'orange'
  };
  return <Badge variant={variants[policy] || 'gray'}>{policy}</Badge>;
}

// Calculate duration in days between two dates
function calculateDurationDays(startDate?: string, endDate?: string): number | null {
  if (!startDate) return null;
  const start = new Date(startDate);
  const end = endDate ? new Date(endDate) : new Date();
  const diffTime = end.getTime() - start.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return diffDays > 0 ? diffDays : 0;
}

// Format date for display
function formatDate(dateStr?: string): string {
  if (!dateStr) return 'Present';
  return new Date(dateStr).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}

// Assignment Card Component
interface AssignmentCardProps {
  assignment: Assignment;
  onEdit: (assignment: Assignment) => void;
  onEnd: (assignment: Assignment) => void;
  onDelete: (assignment: Assignment) => void;
  isUpdating: boolean;
  isEnding: boolean;
  isDeleting: boolean;
}

function AssignmentCard({
  assignment,
  onEdit,
  onEnd,
  onDelete,
  isUpdating,
  isEnding,
  isDeleting
}: AssignmentCardProps) {
  const durationDays = calculateDurationDays(assignment.start_date, assignment.end_date);

  return (
    <div className="flex items-start justify-between gap-3 rounded-lg border border-gray-100 bg-white p-4">
      <div className="flex-1 space-y-2">
        {/* Header: Employee name and status */}
        <div className="flex items-center gap-2">
          <span className="font-semibold text-gray-900">
            {assignment.employee_name || assignment.employee || 'Unassigned'}
          </span>
          <AssignmentStatusBadge isActive={assignment.is_active} />
        </div>

        {/* Hierarchy: client -> project -> site */}
        <div className="text-sm text-gray-600">
          <span className="font-medium">{assignment.client_name}</span>
          {' → '}
          <span className="font-medium">{assignment.project_name}</span>
          {assignment.site_name && (
            <>
              {' → '}
              <span>{assignment.site_name}</span>
            </>
          )}
        </div>

        {/* Date range and duration */}
        <div className="text-sm text-gray-500">
          <span>{formatDate(assignment.start_date)}</span>
          {' – '}
          <span>{formatDate(assignment.end_date)}</span>
          {durationDays !== null && (
            <span className="ml-2 text-gray-400">({durationDays} days)</span>
          )}
        </div>

        {/* Policy badge */}
        <div>
          <PolicyBadge policy={assignment.policy} />
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex flex-col gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onEdit(assignment)}
          disabled={isUpdating}
        >
          Edit
        </Button>
        {assignment.is_active && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onEnd(assignment)}
            disabled={isEnding}
          >
            End
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onDelete(assignment)}
          disabled={isDeleting}
          className="text-red-600 hover:bg-red-50"
        >
          Delete
        </Button>
      </div>
    </div>
  );
}

// Create Assignment Form
interface CreateAssignmentFormProps {
  onClose: () => void;
  onSubmit: (data: {
    employee_id?: string;
    legal_entity: string;
    client: string;
    project: string;
    site?: string;
    policy: 'CAPTURE_ONLY' | 'STRICT_SITE' | 'ADHOC';
    start_date?: string;
    end_date?: string;
  }) => Promise<void>;
  isLoading: boolean;
}

function CreateAssignmentForm({ onClose, onSubmit, isLoading }: CreateAssignmentFormProps) {
  const toast = useToast();
  const [employeeId, setEmployeeId] = useState('');
  const [legalEntity, setLegalEntity] = useState('');
  const [client, setClient] = useState('');
  const [project, setProject] = useState('');
  const [site, setSite] = useState('');
  const [policy, setPolicy] = useState<'CAPTURE_ONLY' | 'STRICT_SITE' | 'ADHOC'>('CAPTURE_ONLY');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const handleSubmit = async () => {
    if (!legalEntity.trim() || !client.trim() || !project.trim()) {
      toast.error('Legal Entity, Client, and Project are required');
      return;
    }

    const data = {
      employee_id: employeeId.trim() || undefined,
      legal_entity: legalEntity.trim(),
      client: client.trim(),
      project: project.trim(),
      site: site.trim() || undefined,
      policy,
      start_date: startDate.trim() || undefined,
      end_date: endDate.trim() || undefined
    };

    await onSubmit(data);
  };

  return (
    <div className="space-y-4">
      <Input
        label="Employee ID (optional)"
        value={employeeId}
        onChange={(e) => setEmployeeId(e.target.value)}
        placeholder="Leave empty to create without employee"
      />

      <Input
        label="Legal Entity *"
        value={legalEntity}
        onChange={(e) => setLegalEntity(e.target.value)}
        placeholder="e.g., 1"
        required
      />

      <Input
        label="Client *"
        value={client}
        onChange={(e) => setClient(e.target.value)}
        placeholder="e.g., 2"
        required
      />

      <Input
        label="Project *"
        value={project}
        onChange={(e) => setProject(e.target.value)}
        placeholder="e.g., 3"
        required
      />

      <Input
        label="Site (optional)"
        value={site}
        onChange={(e) => setSite(e.target.value)}
        placeholder="e.g., 4"
      />

      <Select
        label="Policy *"
        options={POLICY_OPTIONS}
        value={policy}
        onChange={(e) => setPolicy(e.target.value as 'CAPTURE_ONLY' | 'STRICT_SITE' | 'ADHOC')}
      />

      <Input
        label="Start Date (optional)"
        type="date"
        value={startDate}
        onChange={(e) => setStartDate(e.target.value)}
      />

      <Input
        label="End Date (optional)"
        type="date"
        value={endDate}
        onChange={(e) => setEndDate(e.target.value)}
        min={startDate}
      />

      <div className="flex justify-end gap-3 pt-4">
        <Button variant="ghost" onClick={onClose} disabled={isLoading}>
          Cancel
        </Button>
        <Button onClick={handleSubmit} isLoading={isLoading}>
          Create Assignment
        </Button>
      </div>
    </div>
  );
}

// Edit Assignment Drawer
interface EditAssignmentDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  assignment: Assignment | null;
  onUpdate: (id: string, data: {
    employee_id?: string;
    legal_entity?: string;
    client?: string;
    project?: string;
    site?: string;
    policy?: 'CAPTURE_ONLY' | 'STRICT_SITE' | 'ADHOC';
    start_date?: string;
    end_date?: string;
  }) => Promise<void>;
  isLoading: boolean;
}

function EditAssignmentDrawer({ isOpen, onClose, assignment, onUpdate, isLoading }: EditAssignmentDrawerProps) {
  const toast = useToast();
  const [employeeId, setEmployeeId] = useState('');
  const [legalEntity, setLegalEntity] = useState('');
  const [client, setClient] = useState('');
  const [project, setProject] = useState('');
  const [site, setSite] = useState('');
  const [policy, setPolicy] = useState<'CAPTURE_ONLY' | 'STRICT_SITE' | 'ADHOC'>('CAPTURE_ONLY');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Reset form when assignment changes
  useEffect(() => {
    if (assignment) {
      setEmployeeId(assignment.employee || '');
      setLegalEntity(assignment.legal_entity);
      setClient(assignment.client);
      setProject(assignment.project);
      setSite(assignment.site || '');
      setPolicy(assignment.policy);
      setStartDate(assignment.start_date || '');
      setEndDate(assignment.end_date || '');
    }
  }, [assignment]);

  const handleSubmit = async () => {
    if (!assignment) return;

    const data: {
      employee_id?: string;
      legal_entity?: string;
      client?: string;
      project?: string;
      site?: string;
      policy?: 'CAPTURE_ONLY' | 'STRICT_SITE' | 'ADHOC';
      start_date?: string;
      end_date?: string;
    } = {};

    if (employeeId !== assignment.employee) data.employee_id = employeeId.trim() || undefined;
    if (legalEntity !== assignment.legal_entity) data.legal_entity = legalEntity.trim();
    if (client !== assignment.client) data.client = client.trim();
    if (project !== assignment.project) data.project = project.trim();
    if (site !== (assignment.site || '')) data.site = site.trim() || undefined;
    if (policy !== assignment.policy) data.policy = policy;
    if (startDate !== (assignment.start_date || '')) data.start_date = startDate.trim() || undefined;
    if (endDate !== (assignment.end_date || '')) data.end_date = endDate.trim() || undefined;

    if (Object.keys(data).length === 0) {
      toast.error('No changes to save');
      return;
    }

    await onUpdate(assignment.id, data);
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Edit Assignment"
      footer={
        <div className="flex justify-end gap-3">
          <Button variant="ghost" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} isLoading={isLoading}>
            Save Changes
          </Button>
        </div>
      }
    >
      {assignment ? (
        <div className="space-y-4">
          <div className="rounded-lg bg-gray-50 p-3 text-sm">
            <p className="font-medium text-gray-900">
              {assignment.employee_name || assignment.employee || 'Unassigned'}
            </p>
            <p className="text-gray-600">{assignment.client_name} → {assignment.project_name}</p>
          </div>

          <Input
            label="Employee ID"
            value={employeeId}
            onChange={(e) => setEmployeeId(e.target.value)}
            placeholder="Leave empty to remove employee"
          />

          <Input
            label="Legal Entity"
            value={legalEntity}
            onChange={(e) => setLegalEntity(e.target.value)}
          />

          <Input
            label="Client"
            value={client}
            onChange={(e) => setClient(e.target.value)}
          />

          <Input
            label="Project"
            value={project}
            onChange={(e) => setProject(e.target.value)}
          />

          <Input
            label="Site"
            value={site}
            onChange={(e) => setSite(e.target.value)}
            placeholder="Leave empty if no site"
          />

          <Select
            label="Policy"
            options={POLICY_OPTIONS}
            value={policy}
            onChange={(e) => setPolicy(e.target.value as 'CAPTURE_ONLY' | 'STRICT_SITE' | 'ADHOC')}
          />

          <Input
            label="Start Date"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />

          <Input
            label="End Date"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            min={startDate}
          />
        </div>
      ) : (
        <p className="text-gray-500">No assignment selected</p>
      )}
    </Drawer>
  );
}

// Main Page Component
export function HRWorkAssignmentsPage() {
  const toast = useToast();
  const assignmentsQuery = useHrAssignments();
  const createMutation = useHrCreateAssignment();
  const updateMutation = useHrUpdateAssignment();
  const endMutation = useHrEndAssignment();
  const deleteMutation = useHrDeleteAssignment();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editDrawerOpen, setEditDrawerOpen] = useState(false);
  const [selectedAssignment, setSelectedAssignment] = useState<Assignment | null>(null);

  // Get assignments from paginated response
  const assignments = assignmentsQuery.data?.results || [];

  // Filter assignments
  const filteredAssignments = useMemo(() => {
    return assignments.filter((assignment: Assignment) => {
      // Status filter
      if (statusFilter === 'active' && !assignment.is_active) return false;
      if (statusFilter === 'inactive' && assignment.is_active) return false;

      // Search filter
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const haystack = [
          assignment.employee_name || '',
          assignment.employee || '',
          assignment.client_name,
          assignment.project_name,
          assignment.site_name || '',
          assignment.policy
        ].join(' ').toLowerCase();

        return haystack.includes(query);
      }

      return true;
    });
  }, [assignments, searchQuery, statusFilter]);

  // Create assignment handler
  const handleCreateAssignment = async (data: {
    employee_id?: string;
    legal_entity: string;
    client: string;
    project: string;
    site?: string;
    policy: 'CAPTURE_ONLY' | 'STRICT_SITE' | 'ADHOC';
    start_date?: string;
    end_date?: string;
  }) => {
    try {
      await createMutation.mutateAsync(data);
      toast.success('Assignment created successfully');
      setCreateModalOpen(false);
    } catch (error) {
      toast.error(getApiError(error));
    }
  };

  // Update assignment handler
  const handleUpdateAssignment = async (id: string, data: {
    employee_id?: string;
    legal_entity?: string;
    client?: string;
    project?: string;
    site?: string;
    policy?: 'CAPTURE_ONLY' | 'STRICT_SITE' | 'ADHOC';
    start_date?: string;
    end_date?: string;
  }) => {
    try {
      await updateMutation.mutateAsync({ id, ...data });
      toast.success('Assignment updated successfully');
      setEditDrawerOpen(false);
      setSelectedAssignment(null);
    } catch (error) {
      toast.error(getApiError(error));
    }
  };

  // End assignment handler
  const handleEndAssignment = async (assignment: Assignment) => {
    const confirmed = window.confirm(
      `End assignment for "${assignment.employee_name || assignment.employee || 'Unassigned'}"?`
    );
    if (!confirmed) return;

    try {
      await endMutation.mutateAsync({ id: assignment.id });
      toast.success('Assignment ended successfully');
    } catch (error) {
      toast.error(getApiError(error));
    }
  };

  // Delete assignment handler
  const handleDeleteAssignment = async (assignment: Assignment) => {
    const confirmed = window.confirm(
      `Delete assignment for "${assignment.employee_name || assignment.employee || 'Unassigned'}"? This action cannot be undone.`
    );
    if (!confirmed) return;

    try {
      await deleteMutation.mutateAsync(assignment.id);
      toast.success('Assignment deleted successfully');
    } catch (error) {
      toast.error(getApiError(error));
    }
  };

  // Open edit drawer
  const openEditDrawer = (assignment: Assignment) => {
    setSelectedAssignment(assignment);
    setEditDrawerOpen(true);
  };

  // Close edit drawer
  const closeEditDrawer = () => {
    setEditDrawerOpen(false);
    setSelectedAssignment(null);
  };

  // Close create modal
  const closeCreateModal = () => {
    setCreateModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Work Assignments</h1>
          <p className="text-gray-500">Assign employees to projects, entities, and site policies.</p>
        </div>
        <Button onClick={() => setCreateModalOpen(true)}>Create Assignment</Button>
      </div>

      {/* Filters */}
      <Card title="Filters">
        <div className="flex flex-col sm:flex-row gap-4">
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by employee, client, project, site..."
            className="flex-1"
          />
          <Select
            options={STATUS_OPTIONS}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="sm:w-48"
          />
        </div>
      </Card>

      {/* Assignments List */}
      <Card title={`Assignments (${filteredAssignments.length})`}>
        {assignmentsQuery.isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : filteredAssignments.length > 0 ? (
          <div className="space-y-3">
            {filteredAssignments.map((assignment: Assignment) => (
              <AssignmentCard
                key={assignment.id}
                assignment={assignment}
                onEdit={openEditDrawer}
                onEnd={handleEndAssignment}
                onDelete={handleDeleteAssignment}
                isUpdating={updateMutation.isPending}
                isEnding={endMutation.isPending}
                isDeleting={deleteMutation.isPending}
              />
            ))}
          </div>
        ) : (
          <div className="py-12 text-center">
            <p className="text-gray-500">
              {searchQuery || statusFilter !== 'all'
                ? 'No assignments match your filters.'
                : 'No assignments found. Create your first assignment to get started.'}
            </p>
          </div>
        )}
      </Card>

      {/* Create Assignment Modal */}
      <Modal
        isOpen={createModalOpen}
        onClose={closeCreateModal}
        title="Create Assignment"
        size="lg"
      >
        <CreateAssignmentForm
          onClose={closeCreateModal}
          onSubmit={handleCreateAssignment}
          isLoading={createMutation.isPending}
        />
      </Modal>

      {/* Edit Assignment Drawer */}
      <EditAssignmentDrawer
        isOpen={editDrawerOpen}
        onClose={closeEditDrawer}
        assignment={selectedAssignment}
        onUpdate={handleUpdateAssignment}
        isLoading={updateMutation.isPending}
      />
    </div>
  );
}
