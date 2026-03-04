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
  useHrDeleteAssignment,
  useHrBulkCreateAssignments,
  useHrPeople,
  useHrLegalEntities,
  useHrCreateClient,
  useHrCreateSite,
  useHrClients,
  useHrProjects,
  useHrSites
} from '../../hooks';
import { getApiError } from '../../api/client';
import { useToast } from '../../components/common/Toast';
import type {
  Assignment,
  EmployeeProfile,
  LegalEntity,
  Client,
  Project,
  ClientSite
} from '../../types';

// Policy options for select dropdown
const POLICY_OPTIONS = [
  { value: 'CAPTURE_ONLY', label: 'Capture Only' },
  { value: 'STRICT_SITE', label: 'Strict Site' },
  { value: 'ADHOC', label: 'Ad-hoc' }
];

// Status filter options
const STATUS_OPTIONS = [
  { value: 'all', label: 'All Statuses' },
  { value: 'active', label: 'Active Only' },
  { value: 'inactive', label: 'Inactive Only' }
];

const CREATE_CLIENT_OPTION_VALUE = '__create_new_client__';
const CREATE_SITE_OPTION_VALUE = '__create_new_site__';
const DEFAULT_SITE_RADIUS_M = '150';

function toNullableString(value: string): string | null {
  const normalized = value.trim();
  return normalized ? normalized : null;
}

// Status badge component - uses calculated status from backend
function AssignmentStatusBadge({ status, isActive }: { status?: string; isActive: boolean }) {
  // Use calculated status if available, otherwise fall back to is_active
  const displayStatus = status || (isActive ? 'ACTIVE' : 'ENDED');

  const variants: Record<string, 'aqua' | 'green' | 'gray' | 'yellow'> = {
    ACTIVE: 'aqua',
    SCHEDULED: 'green',
    ENDED: 'gray'
  };

  return (
    <Badge variant={variants[displayStatus] || 'gray'}>
      {displayStatus}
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
  const labels: Record<string, string> = {
    CAPTURE_ONLY: 'Capture Only',
    STRICT_SITE: 'Strict Site',
    ADHOC: 'Ad-hoc'
  };
  return <Badge variant={variants[policy] || 'gray'}>{labels[policy] || policy}</Badge>;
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

function employeeDisplayName(profile: EmployeeProfile): string {
  const user = profile.user;
  if (user?.full_name) return user.full_name;
  const first = user?.first_name || '';
  const last = user?.last_name || '';
  const full = `${first} ${last}`.trim();
  return full || user?.email || profile.user_id || 'Unknown Employee';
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
  const durationDays = assignment.duration_days ?? calculateDurationDays(assignment.start_date, assignment.end_date);

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-gray-100 bg-white p-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex-1 space-y-2">
        {/* Header: Employee name and status */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-gray-900">
            {assignment.employee_name || assignment.employee || 'Unassigned'}
          </span>
          <AssignmentStatusBadge status={assignment.status} isActive={assignment.is_active} />
          {assignment.employee_email && (
            <span className="text-xs text-gray-400">({assignment.employee_email})</span>
          )}
        </div>

        {/* Hierarchy: client -> project -> site */}
        <div className="text-sm text-gray-600">
          <span className="font-medium">{assignment.client_name}</span>
          {' -> '}
          <span className="font-medium">{assignment.project_name}</span>
          {assignment.site_name && (
            <>
              {' -> '}
              <span>{assignment.site_name}</span>
            </>
          )}
        </div>

        {/* Work area (if present) */}
        {assignment.work_area && (
          <div className="text-sm text-gray-500">
            <span className="font-medium">Work Area:</span> {assignment.work_area}
          </div>
        )}

        {/* Date range and duration */}
        <div className="text-sm text-gray-500">
          <span>{formatDate(assignment.start_date)}</span>
          {' - '}
          <span>{formatDate(assignment.end_date)}</span>
          {durationDays !== null && (
            <span className="ml-2 text-gray-400">({durationDays} days)</span>
          )}
        </div>

        {/* GPS tracking info (if present) */}
        {(assignment.check_in_lat || assignment.check_in_lng || assignment.check_in_time) && (
          <div className="text-xs text-gray-400">
            GPS: {assignment.check_in_lat?.toFixed(6) ?? '-'}, {assignment.check_in_lng?.toFixed(6) ?? '-'}
            {assignment.check_in_time && ` @ ${new Date(assignment.check_in_time).toLocaleString()}`}
          </div>
        )}

        {/* Policy badge */}
        <div>
          <PolicyBadge policy={assignment.policy} />
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex w-full flex-col gap-2 sm:w-auto">
        <Button
          variant="secondary"
          size="sm"
          className="w-full sm:w-auto"
          onClick={() => onEdit(assignment)}
          disabled={isUpdating}
        >
          Edit
        </Button>
        {assignment.is_active && (
          <Button
            variant="secondary"
            size="sm"
            className="w-full sm:w-auto"
            onClick={() => onEnd(assignment)}
            disabled={isEnding}
          >
            End
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          className="w-full text-red-600 hover:bg-red-50 sm:w-auto"
          onClick={() => onDelete(assignment)}
          disabled={isDeleting}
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
    employee: string;
    legal_entity: string;
    client: string;
    project: string;
    site?: string;
    work_area?: string;
    policy: 'CAPTURE_ONLY' | 'STRICT_SITE' | 'ADHOC';
    start_date?: string;
    end_date?: string;
  }) => Promise<void>;
  isLoading: boolean;
}

function CreateAssignmentForm({ onClose, onSubmit, isLoading }: CreateAssignmentFormProps) {
  const toast = useToast();
  const peopleQuery = useHrPeople();
  const legalEntitiesQuery = useHrLegalEntities();
  const clientsQuery = useHrClients();
  const createClientMutation = useHrCreateClient();
  const createSiteMutation = useHrCreateSite();
  const [employee, setEmployee] = useState('');
  const [legalEntity, setLegalEntity] = useState('');
  const [client, setClient] = useState('');
  const projectsQuery = useHrProjects(client || undefined);
  const sitesQuery = useHrSites(client || undefined);
  const [project, setProject] = useState('');
  const [site, setSite] = useState('');
  const [workArea, setWorkArea] = useState('');
  const [policy, setPolicy] = useState<'CAPTURE_ONLY' | 'STRICT_SITE' | 'ADHOC'>('CAPTURE_ONLY');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [createClientModalOpen, setCreateClientModalOpen] = useState(false);
  const [newClientName, setNewClientName] = useState('');
  const [newClientProjectName, setNewClientProjectName] = useState('');
  const [newClientSiteName, setNewClientSiteName] = useState('');
  const [newClientSiteAddress, setNewClientSiteAddress] = useState('');
  const [newClientSiteLat, setNewClientSiteLat] = useState('');
  const [newClientSiteLng, setNewClientSiteLng] = useState('');
  const [newClientSiteRadius, setNewClientSiteRadius] = useState(DEFAULT_SITE_RADIUS_M);
  const [newClientError, setNewClientError] = useState<string | null>(null);
  const [createSiteModalOpen, setCreateSiteModalOpen] = useState(false);
  const [newSiteName, setNewSiteName] = useState('');
  const [newSiteAddress, setNewSiteAddress] = useState('');
  const [newSiteLat, setNewSiteLat] = useState('');
  const [newSiteLng, setNewSiteLng] = useState('');
  const [newSiteRadius, setNewSiteRadius] = useState(DEFAULT_SITE_RADIUS_M);
  const [newSiteError, setNewSiteError] = useState<string | null>(null);

  const peopleList = useMemo(
    () => ((peopleQuery.data?.available ? peopleQuery.data.data : []).filter((item) => item.is_active)),
    [peopleQuery.data]
  );
  const legalEntityList = useMemo(
    () => (legalEntitiesQuery.data?.available ? legalEntitiesQuery.data.data : []),
    [legalEntitiesQuery.data]
  );
  const clientList = useMemo(
    () => (clientsQuery.data?.available ? clientsQuery.data.data : []),
    [clientsQuery.data]
  );
  const projectList = useMemo(
    () => (projectsQuery.data?.available ? projectsQuery.data.data : []),
    [projectsQuery.data]
  );
  const siteList = useMemo(
    () => (sitesQuery.data?.available ? sitesQuery.data.data : []),
    [sitesQuery.data]
  );

  const employeeOptions = useMemo(
    () =>
      peopleList.map((item: EmployeeProfile) => ({
        value: item.id,
        label: item.user?.email ? `${employeeDisplayName(item)} (${item.user.email})` : employeeDisplayName(item)
      })),
    [peopleList]
  );
  const legalEntityOptions = useMemo(
    () =>
      legalEntityList.map((item: LegalEntity) => ({
        value: item.id,
        label: `${item.name} (${item.code})`
      })),
    [legalEntityList]
  );
  const clientOptions = useMemo(
    () => [
      ...clientList.map((item: Client) => ({
        value: item.id,
        label: item.name
      })),
      { value: CREATE_CLIENT_OPTION_VALUE, label: '+ Create new client' }
    ],
    [clientList]
  );
  const projectOptions = useMemo(
    () =>
      projectList.map((item: Project) => ({
        value: item.id,
        label: item.name
      })),
    [projectList]
  );
  const siteOptions = useMemo(
    () => [
      ...siteList.map((item: ClientSite) => ({
        value: item.id,
        label: item.name
      })),
      ...(client ? [{ value: CREATE_SITE_OPTION_VALUE, label: '+ Create new site' }] : [])
    ],
    [siteList, client]
  );

  const hasUnavailableOptions =
    peopleQuery.data?.available === false ||
    legalEntitiesQuery.data?.available === false ||
    clientsQuery.data?.available === false ||
    projectsQuery.data?.available === false ||
    sitesQuery.data?.available === false;

  const handleSubmit = async () => {
    if (!employee || !legalEntity || !client || !project) {
      toast.error('Employee, Company, Client, and Project are required');
      return;
    }

    const data = {
      employee,
      legal_entity: legalEntity,
      client,
      project,
      site: site || undefined,
      work_area: workArea || undefined,
      policy,
      start_date: startDate || undefined,
      end_date: endDate || undefined
    };

    await onSubmit(data);
  };

  const handleClientChange = (nextClient: string) => {
    if (nextClient === CREATE_CLIENT_OPTION_VALUE) {
      setNewClientName('');
      setNewClientProjectName('');
      setNewClientSiteName('');
      setNewClientSiteAddress('');
      setNewClientSiteLat('');
      setNewClientSiteLng('');
      setNewClientSiteRadius(DEFAULT_SITE_RADIUS_M);
      setNewClientError(null);
      setCreateClientModalOpen(true);
      return;
    }

    setClient(nextClient);
    setProject('');
    setSite('');
  };

  const handleSiteChange = (nextSite: string) => {
    if (nextSite === CREATE_SITE_OPTION_VALUE) {
      if (!client) {
        toast.error('Select a client before creating a site');
        return;
      }
      setNewSiteName('');
      setNewSiteAddress('');
      setNewSiteLat('');
      setNewSiteLng('');
      setNewSiteRadius(DEFAULT_SITE_RADIUS_M);
      setNewSiteError(null);
      setCreateSiteModalOpen(true);
      return;
    }

    setSite(nextSite);
  };

  const closeCreateClientModal = () => {
    setCreateClientModalOpen(false);
    setNewClientName('');
    setNewClientProjectName('');
    setNewClientSiteName('');
    setNewClientSiteAddress('');
    setNewClientSiteLat('');
    setNewClientSiteLng('');
    setNewClientSiteRadius(DEFAULT_SITE_RADIUS_M);
    setNewClientError(null);
  };

  const closeCreateSiteModal = () => {
    setCreateSiteModalOpen(false);
    setNewSiteName('');
    setNewSiteAddress('');
    setNewSiteLat('');
    setNewSiteLng('');
    setNewSiteRadius(DEFAULT_SITE_RADIUS_M);
    setNewSiteError(null);
  };

  const handleCreateClient = async () => {
    const normalizedClientName = newClientName.trim();
    const normalizedProjectName = newClientProjectName.trim();
    const normalizedSiteName = newClientSiteName.trim();

    if (!normalizedClientName) {
      setNewClientError('Client name is required.');
      return;
    }
    if (!normalizedProjectName) {
      setNewClientError('Initial project name is required.');
      return;
    }

    let parsedSiteRadius: number | undefined;
    if (normalizedSiteName) {
      parsedSiteRadius = Number(newClientSiteRadius);
      if (!Number.isFinite(parsedSiteRadius) || parsedSiteRadius < 1 || parsedSiteRadius > 5000) {
        setNewClientError('Site radius must be between 1 and 5000 meters.');
        return;
      }
    } else if (
      newClientSiteAddress.trim() ||
      newClientSiteLat.trim() ||
      newClientSiteLng.trim()
    ) {
      setNewClientError('Provide a site name to include site details.');
      return;
    }

    setNewClientError(null);
    try {
      const result = await createClientMutation.mutateAsync({
        name: normalizedClientName,
        initial_project_name: normalizedProjectName,
        initial_site_name: normalizedSiteName || undefined,
        initial_site_address: normalizedSiteName ? toNullableString(newClientSiteAddress) : undefined,
        initial_site_lat: normalizedSiteName ? toNullableString(newClientSiteLat) : undefined,
        initial_site_lng: normalizedSiteName ? toNullableString(newClientSiteLng) : undefined,
        initial_site_radius_m: normalizedSiteName ? Math.round(parsedSiteRadius as number) : undefined,
      });
      if (!result.available) {
        setNewClientError('Client creation endpoint is not available.');
        return;
      }

      setClient(result.data.id);
      setProject(result.data.created_project_id || '');
      setSite(result.data.created_site_id || '');
      await clientsQuery.refetch();
      closeCreateClientModal();
      toast.success('Client setup created successfully');
    } catch (error) {
      setNewClientError(getApiError(error));
    }
  };

  const handleCreateSite = async () => {
    if (!client) {
      setNewSiteError('Select a client first.');
      return;
    }

    const normalizedSiteName = newSiteName.trim();
    if (!normalizedSiteName) {
      setNewSiteError('Site name is required.');
      return;
    }

    const parsedRadius = Number(newSiteRadius);
    if (!Number.isFinite(parsedRadius) || parsedRadius < 1 || parsedRadius > 5000) {
      setNewSiteError('Radius must be between 1 and 5000 meters.');
      return;
    }

    setNewSiteError(null);
    try {
      const result = await createSiteMutation.mutateAsync({
        client_id: client,
        name: normalizedSiteName,
        address: toNullableString(newSiteAddress),
        lat: toNullableString(newSiteLat),
        lng: toNullableString(newSiteLng),
        radius_m: Math.round(parsedRadius)
      });

      if (!result.available) {
        setNewSiteError('Site creation endpoint is not available.');
        return;
      }

      await sitesQuery.refetch();
      setSite(result.data.id);
      closeCreateSiteModal();
      toast.success('Site created successfully');
    } catch (error) {
      setNewSiteError(getApiError(error));
    }
  };

  return (
    <div className="space-y-4">
      {hasUnavailableOptions ? (
        <div className="rounded-lg border border-yellow-200 bg-yellow-50 px-3 py-2 text-xs text-yellow-800">
          Some reference lists are unavailable from the backend right now. Fields may be limited.
        </div>
      ) : null}

      <Select
        label="Employee *"
        value={employee}
        onChange={(e) => setEmployee(e.target.value)}
        options={employeeOptions}
        placeholder="Select employee"
        hint="Who this assignment belongs to."
        disabled={peopleQuery.isLoading || !employeeOptions.length}
        required
      />

      <Select
        label="Company *"
        value={legalEntity}
        onChange={(e) => setLegalEntity(e.target.value)}
        options={legalEntityOptions}
        placeholder="Select legal entity"
        hint="The legal company/entity the assignment belongs to."
        disabled={legalEntitiesQuery.isLoading || !legalEntityOptions.length}
        required
      />

      <Select
        label="Client *"
        value={client}
        onChange={(e) => handleClientChange(e.target.value)}
        options={clientOptions}
        placeholder="Select client"
        hint="Select an existing client or choose + Create new client."
        disabled={clientsQuery.isLoading || clientsQuery.data?.available === false}
        required
      />

      <Select
        label="Project *"
        value={project}
        onChange={(e) => setProject(e.target.value)}
        options={projectOptions}
        placeholder={client ? 'Select project' : 'Select a client first'}
        hint="The project under the selected client."
        disabled={!client || projectsQuery.isLoading || !projectOptions.length}
        required
      />

      <Select
        label="Site (optional)"
        value={site}
        onChange={(e) => handleSiteChange(e.target.value)}
        options={siteOptions}
        placeholder={client ? 'No site (optional)' : 'Select a client first'}
        hint={client ? 'Select existing site or choose + Create new site.' : 'Select a client first'}
        disabled={!client || sitesQuery.isLoading}
      />

      <Input
        label="Work Area (optional)"
        value={workArea}
        onChange={(e) => setWorkArea(e.target.value)}
        placeholder="e.g., Building A, Floor 3, Warehouse"
        hint="Specific area within the site for more granular tracking."
      />

      <Select
        label="Policy *"
        options={POLICY_OPTIONS}
        value={policy}
        onChange={(e) => setPolicy(e.target.value as 'CAPTURE_ONLY' | 'STRICT_SITE' | 'ADHOC')}
        hint="Capture Only: records GPS. Strict Site: flags events outside site radius. Ad-hoc: flexible assignment policy."
      />

      <Input
        label="Start Date (optional)"
        type="date"
        value={startDate}
        onChange={(e) => setStartDate(e.target.value)}
        hint="First active day for this assignment."
      />

      <Input
        label="End Date (optional)"
        type="date"
        value={endDate}
        onChange={(e) => setEndDate(e.target.value)}
        min={startDate}
        hint="Last active day. Leave empty for open-ended."
      />

      <div className="flex justify-end gap-3 pt-4">
        <Button variant="ghost" onClick={onClose} disabled={isLoading}>
          Cancel
        </Button>
        <Button onClick={handleSubmit} isLoading={isLoading}>
          Create Assignment
        </Button>
      </div>

      <Modal
        isOpen={createClientModalOpen}
        onClose={closeCreateClientModal}
        title="Create Client"
        footer={
          <>
            <Button variant="ghost" onClick={closeCreateClientModal}>
              Cancel
            </Button>
            <Button onClick={handleCreateClient} isLoading={createClientMutation.isPending}>
              Create Client
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="Client Name *"
            value={newClientName}
            onChange={(e) => {
              setNewClientName(e.target.value);
              setNewClientError(null);
            }}
            placeholder="e.g. Acme Logistics"
            error={newClientError || undefined}
            hint="Client will be created in your organization."
          />

          <Input
            label="Initial Project Name *"
            value={newClientProjectName}
            onChange={(e) => {
              setNewClientProjectName(e.target.value);
              setNewClientError(null);
            }}
            placeholder="e.g. Payroll Migration"
            hint="Required so this client is immediately usable in assignments."
          />

          <Input
            label="Initial Site Name (optional)"
            value={newClientSiteName}
            onChange={(e) => {
              setNewClientSiteName(e.target.value);
              setNewClientError(null);
            }}
            placeholder="e.g. Victoria Island Office"
            hint="Optional starter site for this client."
          />

          <Input
            label="Initial Site Address (optional)"
            value={newClientSiteAddress}
            onChange={(e) => {
              setNewClientSiteAddress(e.target.value);
              setNewClientError(null);
            }}
            placeholder="Street, city, state"
          />

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <Input
              label="Initial Site Lat (optional)"
              value={newClientSiteLat}
              onChange={(e) => {
                setNewClientSiteLat(e.target.value);
                setNewClientError(null);
              }}
              placeholder="e.g. 6.5244"
            />
            <Input
              label="Initial Site Lng (optional)"
              value={newClientSiteLng}
              onChange={(e) => {
                setNewClientSiteLng(e.target.value);
                setNewClientError(null);
              }}
              placeholder="e.g. 3.3792"
            />
            <Input
              label="Initial Site Radius (m)"
              type="number"
              min={1}
              max={5000}
              value={newClientSiteRadius}
              onChange={(e) => {
                setNewClientSiteRadius(e.target.value);
                setNewClientError(null);
              }}
              hint="Only used when initial site name is provided."
            />
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={createSiteModalOpen}
        onClose={closeCreateSiteModal}
        title="Create Site"
        footer={
          <>
            <Button variant="ghost" onClick={closeCreateSiteModal}>
              Cancel
            </Button>
            <Button onClick={handleCreateSite} isLoading={createSiteMutation.isPending}>
              Create Site
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="Site Name"
            value={newSiteName}
            onChange={(e) => {
              setNewSiteName(e.target.value);
              setNewSiteError(null);
            }}
            placeholder="e.g. Victoria Island Depot"
            error={newSiteError || undefined}
          />

          <Input
            label="Address (optional)"
            value={newSiteAddress}
            onChange={(e) => {
              setNewSiteAddress(e.target.value);
              setNewSiteError(null);
            }}
            placeholder="Street, city, state"
          />

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <Input
              label="Latitude (optional)"
              value={newSiteLat}
              onChange={(e) => {
                setNewSiteLat(e.target.value);
                setNewSiteError(null);
              }}
              placeholder="e.g. 6.5244"
            />
            <Input
              label="Longitude (optional)"
              value={newSiteLng}
              onChange={(e) => {
                setNewSiteLng(e.target.value);
                setNewSiteError(null);
              }}
              placeholder="e.g. 3.3792"
            />
            <Input
              label="Radius (m)"
              type="number"
              min={1}
              max={5000}
              value={newSiteRadius}
              onChange={(e) => {
                setNewSiteRadius(e.target.value);
                setNewSiteError(null);
              }}
            />
          </div>

          {newSiteError ? <p className="text-sm text-red-600">{newSiteError}</p> : null}
        </div>
      </Modal>
    </div>
  );
}

// Edit Assignment Drawer
interface EditAssignmentDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  assignment: Assignment | null;
  onUpdate: (id: string, data: {
    site?: string;
    work_area?: string;
    policy?: 'CAPTURE_ONLY' | 'STRICT_SITE' | 'ADHOC';
    start_date?: string;
    end_date?: string;
  }) => Promise<void>;
  isLoading: boolean;
}

function EditAssignmentDrawer({ isOpen, onClose, assignment, onUpdate, isLoading }: EditAssignmentDrawerProps) {
  const toast = useToast();
  const sitesQuery = useHrSites(assignment?.client);
  const [site, setSite] = useState('');
  const [workArea, setWorkArea] = useState('');
  const [policy, setPolicy] = useState<'CAPTURE_ONLY' | 'STRICT_SITE' | 'ADHOC'>('CAPTURE_ONLY');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const siteList = useMemo(
    () => (sitesQuery.data?.available ? sitesQuery.data.data : []),
    [sitesQuery.data]
  );
  const siteOptions = useMemo(
    () =>
      siteList.map((item: ClientSite) => ({
        value: item.id,
        label: item.name
      })),
    [siteList]
  );

  // Reset form when assignment changes
  useEffect(() => {
    if (assignment) {
      setSite(assignment.site || '');
      setWorkArea(assignment.work_area || '');
      setPolicy(assignment.policy);
      setStartDate(assignment.start_date || '');
      setEndDate(assignment.end_date || '');
    }
  }, [assignment]);

  const handleSubmit = async () => {
    if (!assignment) return;

    const data: {
      site?: string;
      work_area?: string;
      policy?: 'CAPTURE_ONLY' | 'STRICT_SITE' | 'ADHOC';
      start_date?: string;
      end_date?: string;
    } = {};

    if (site !== (assignment.site || '')) data.site = site || undefined;
    if (workArea !== (assignment.work_area || '')) data.work_area = workArea || undefined;
    if (policy !== assignment.policy) data.policy = policy;
    if (startDate !== (assignment.start_date || '')) data.start_date = startDate || undefined;
    if (endDate !== (assignment.end_date || '')) data.end_date = endDate || undefined;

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
          {sitesQuery.data?.available === false ? (
            <div className="rounded-lg border border-yellow-200 bg-yellow-50 px-3 py-2 text-xs text-yellow-800">
              Site list is unavailable from backend right now. You can still update other fields.
            </div>
          ) : null}

          <div className="rounded-lg bg-gray-50 p-3 text-sm">
            <p className="font-medium text-gray-900">
              {assignment.employee_name || 'Unknown Employee'}
            </p>
            <p className="text-gray-600">
              {assignment.client_name}
              {' -> '}
              {assignment.project_name}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              Company: {assignment.legal_entity_name || assignment.legal_entity}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              Employee, legal entity, client, and project cannot be changed after creation.
            </p>
          </div>

          <Select
            label="Site (optional)"
            value={site}
            onChange={(e) => setSite(e.target.value)}
            options={siteOptions}
            placeholder="No site (optional)"
            hint="Physical work location. For Strict Site policy, events outside the site radius are flagged."
            disabled={sitesQuery.isLoading}
          />

          <Input
            label="Work Area (optional)"
            value={workArea}
            onChange={(e) => setWorkArea(e.target.value)}
            placeholder="e.g., Building A, Floor 3, Warehouse"
            hint="Specific area within the site for more granular tracking."
          />

          <Select
            label="Policy"
            options={POLICY_OPTIONS}
            value={policy}
            onChange={(e) => setPolicy(e.target.value as 'CAPTURE_ONLY' | 'STRICT_SITE' | 'ADHOC')}
            hint="Capture Only: records GPS. Strict Site: flags events outside site radius. Ad-hoc: flexible assignment policy."
          />

          <Input
            label="Start Date"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            hint="First active day for this assignment."
          />

          <Input
            label="End Date"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            min={startDate}
            hint="Last active day. Leave empty for open-ended."
          />
        </div>
      ) : (
        <p className="text-gray-500">No assignment selected</p>
      )}
    </Drawer>
  );
}

// Bulk Assignment Form Component
interface BulkAssignmentFormProps {
  onClose: () => void;
  onSubmit: (data: {
    employee_ids: string[];
    client_id: string;
    project_id: string;
    site_id?: string;
    work_area?: string;
    start_date?: string;
    end_date?: string;
    policy?: 'CAPTURE_ONLY' | 'STRICT_SITE' | 'ADHOC';
  }) => Promise<void>;
  isLoading: boolean;
}

function BulkAssignmentForm({ onClose, onSubmit, isLoading }: BulkAssignmentFormProps) {
  const toast = useToast();
  const peopleQuery = useHrPeople();
  const clientsQuery = useHrClients();
  const [client, setClient] = useState('');
  const projectsQuery = useHrProjects(client || undefined);
  const sitesQuery = useHrSites(client || undefined);
  const [project, setProject] = useState('');
  const [site, setSite] = useState('');
  const [workArea, setWorkArea] = useState('');
  const [selectedEmployees, setSelectedEmployees] = useState<string[]>([]);
  const [policy, setPolicy] = useState<'CAPTURE_ONLY' | 'STRICT_SITE' | 'ADHOC'>('CAPTURE_ONLY');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const peopleList = useMemo(
    () => ((peopleQuery.data?.available ? peopleQuery.data.data : []).filter((item) => item.is_active)),
    [peopleQuery.data]
  );
  const clientList = useMemo(
    () => (clientsQuery.data?.available ? clientsQuery.data.data : []),
    [clientsQuery.data]
  );
  const projectList = useMemo(
    () => (projectsQuery.data?.available ? projectsQuery.data.data : []),
    [projectsQuery.data]
  );
  const siteList = useMemo(
    () => (sitesQuery.data?.available ? sitesQuery.data.data : []),
    [sitesQuery.data]
  );

  const employeeOptions = useMemo(
    () =>
      peopleList.map((item: EmployeeProfile) => ({
        value: item.id,
        label: item.user?.email ? `${employeeDisplayName(item)} (${item.user.email})` : employeeDisplayName(item)
      })),
    [peopleList]
  );
  const clientOptions = useMemo(
    () =>
      clientList.map((item: Client) => ({
        value: item.id,
        label: item.name
      })),
    [clientList]
  );
  const projectOptions = useMemo(
    () =>
      projectList.map((item: Project) => ({
        value: item.id,
        label: item.name
      })),
    [projectList]
  );
  const siteOptions = useMemo(
    () =>
      siteList.map((item: ClientSite) => ({
        value: item.id,
        label: item.name
      })),
    [siteList]
  );

  const handleClientChange = (nextClient: string) => {
    setClient(nextClient);
    setProject('');
    setSite('');
  };

  const handleSubmit = async () => {
    if (selectedEmployees.length === 0) {
      toast.error('Please select at least one employee');
      return;
    }
    if (!client || !project) {
      toast.error('Client and Project are required');
      return;
    }

    const data = {
      employee_ids: selectedEmployees,
      client_id: client,
      project_id: project,
      site_id: site || undefined,
      work_area: workArea || undefined,
      policy,
      start_date: startDate || undefined,
      end_date: endDate || undefined
    };

    await onSubmit(data);
  };

  const toggleEmployee = (employeeId: string) => {
    setSelectedEmployees((prev) =>
      prev.includes(employeeId)
        ? prev.filter((id) => id !== employeeId)
        : [...prev, employeeId]
    );
  };

  const selectAllVisible = () => {
    setSelectedEmployees(employeeOptions.map((e) => e.value));
  };

  const clearAll = () => {
    setSelectedEmployees([]);
  };

  return (
    <div className="space-y-4">
      {/* Employee Selection */}
      <div>
        <div className="mb-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <label className="block text-sm font-medium text-gray-700">
            Select Employees * ({selectedEmployees.length} selected)
          </label>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <Button variant="ghost" size="sm" className="flex-1 sm:flex-none" onClick={selectAllVisible}>
              Select All
            </Button>
            <Button variant="ghost" size="sm" className="flex-1 sm:flex-none" onClick={clearAll}>
              Clear All
            </Button>
          </div>
        </div>
        <div className="max-h-40 overflow-y-auto rounded-lg border border-gray-200 p-2">
          {employeeOptions.length === 0 ? (
            <p className="py-4 text-center text-sm text-gray-500">No employees available</p>
          ) : (
            employeeOptions.map((option) => (
              <label
                key={option.value}
                className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 hover:bg-gray-50"
              >
                <input
                  type="checkbox"
                  checked={selectedEmployees.includes(option.value)}
                  onChange={() => toggleEmployee(option.value)}
                  className="h-4 w-4 rounded border-gray-300 text-aqua-600 focus:ring-aqua-500"
                />
                <span className="text-sm">{option.label}</span>
              </label>
            ))
          )}
        </div>
      </div>

      {/* Client Selection */}
      <Select
        label="Client *"
        value={client}
        onChange={(e) => handleClientChange(e.target.value)}
        options={clientOptions}
        placeholder="Select client"
        hint="The customer/account receiving the work."
        disabled={clientsQuery.isLoading}
        required
      />

      {/* Project Selection */}
      <Select
        label="Project *"
        value={project}
        onChange={(e) => setProject(e.target.value)}
        options={projectOptions}
        placeholder={client ? 'Select project' : 'Select a client first'}
        hint="The project under the selected client."
        disabled={!client || projectsQuery.isLoading}
        required
      />

      {/* Site Selection */}
      <Select
        label="Site (optional)"
        value={site}
        onChange={(e) => setSite(e.target.value)}
        options={siteOptions}
        placeholder={client ? 'No site (optional)' : 'Select a client first'}
        hint="Physical work location. For Strict Site policy, events outside the site radius are flagged."
        disabled={!client || sitesQuery.isLoading}
      />

      {/* Work Area */}
      <Input
        label="Work Area (optional)"
        value={workArea}
        onChange={(e) => setWorkArea(e.target.value)}
        placeholder="e.g., Building A, Floor 3, Warehouse"
        hint="Specific area within the site for more granular tracking."
      />

      {/* Policy Selection */}
      <Select
        label="Policy *"
        options={POLICY_OPTIONS}
        value={policy}
        onChange={(e) => setPolicy(e.target.value as 'CAPTURE_ONLY' | 'STRICT_SITE' | 'ADHOC')}
        hint="Capture Only: records GPS. Strict Site: flags events outside site radius. Ad-hoc: flexible assignment policy."
      />

      {/* Date Range */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="Start Date (optional)"
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          hint="First active day for this assignment."
        />
        <Input
          label="End Date (optional)"
          type="date"
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          min={startDate}
          hint="Last active day. Leave empty for open-ended."
        />
      </div>

      {/* Actions */}
      <div className="flex flex-col-reverse gap-3 pt-4 sm:flex-row sm:justify-end">
        <Button variant="ghost" className="w-full sm:w-auto" onClick={onClose} disabled={isLoading}>
          Cancel
        </Button>
        <Button className="w-full sm:w-auto" onClick={handleSubmit} isLoading={isLoading}>
          Create Assignments ({selectedEmployees.length})
        </Button>
      </div>
    </div>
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
  const bulkCreateMutation = useHrBulkCreateAssignments();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [editDrawerOpen, setEditDrawerOpen] = useState(false);
  const [selectedAssignment, setSelectedAssignment] = useState<Assignment | null>(null);

  // Get assignments from paginated response
  const assignments = useMemo(() => {
    const data = assignmentsQuery.data;
    if (Array.isArray(data)) return data as Assignment[];
    return (data as { results?: Assignment[] })?.results ?? [];
  }, [assignmentsQuery.data]);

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
    employee: string;
    legal_entity: string;
    client: string;
    project: string;
    site?: string;
    work_area?: string;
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
    site?: string;
    work_area?: string;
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

  // Bulk create assignment handler
  const handleBulkCreateAssignment = async (data: {
    employee_ids: string[];
    client_id: string;
    project_id: string;
    site_id?: string;
    work_area?: string;
    start_date?: string;
    end_date?: string;
    policy?: 'CAPTURE_ONLY' | 'STRICT_SITE' | 'ADHOC';
  }) => {
    try {
      const result = await bulkCreateMutation.mutateAsync(data);
      if (result) {
        const count = result.created?.length ?? 0;
        toast.success(`Successfully created ${count} assignment${count !== 1 ? 's' : ''}`);
      } else {
        toast.error('Bulk assignment endpoint is not available');
      }
      setBulkModalOpen(false);
    } catch (error) {
      toast.error(getApiError(error));
    }
  };

  // Close bulk modal
  const closeBulkModal = () => {
    setBulkModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">Work Assignments</h1>
          <p className="text-gray-500">Assign employees to projects, entities, and site policies.</p>
        </div>
        <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <Button className="w-full sm:w-auto" variant="secondary" onClick={() => setBulkModalOpen(true)}>Bulk Create</Button>
          <Button className="w-full sm:w-auto" onClick={() => setCreateModalOpen(true)}>Create Assignment</Button>
        </div>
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

      {/* Bulk Assignment Modal */}
      <Modal
        isOpen={bulkModalOpen}
        onClose={closeBulkModal}
        title="Bulk Create Assignments"
        size="lg"
      >
        <BulkAssignmentForm
          onClose={closeBulkModal}
          onSubmit={handleBulkCreateAssignment}
          isLoading={bulkCreateMutation.isPending}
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

