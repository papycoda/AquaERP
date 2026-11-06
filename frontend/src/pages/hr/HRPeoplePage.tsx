/**
 * HR People Directory (ADMIN-only)
 */

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, Button, Drawer, Input, NotAvailableBanner, Select, Skeleton, Badge } from '../../components/common';
import { OffboardModal } from '../../components/hr';
import { useHrPeople, useHrUpdatePerson } from '../../hooks';
import { getApiError } from '../../api/client';
import { useToast } from '../../components/common/Toast';
import type { EmployeeProfile, UserRole } from '../../types';

type ActiveFilter = 'ALL' | 'ACTIVE' | 'INACTIVE';

function profileDisplayName(profile: EmployeeProfile): string {
  const user = profile.user;
  if (user?.full_name) return user.full_name;
  const first = user?.first_name || '';
  const last = user?.last_name || '';
  const full = `${first} ${last}`.trim();
  return full || user?.email || profile.user_id || 'Staff';
}

export function HRPeoplePage() {
  const toast = useToast();
  const people = useHrPeople();
  const updatePerson = useHrUpdatePerson();

  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<ActiveFilter>('ALL');
  const [entityFilter, setEntityFilter] = useState<string>('');
  const [managerFilter, setManagerFilter] = useState<string>('');

  const [selected, setSelected] = useState<EmployeeProfile | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState<boolean | null>(null);
  const [offboardModalOpen, setOffboardModalOpen] = useState(false);

  const peopleList = useMemo(
    () => (people.data?.available ? people.data.data : []),
    [people.data],
  );
  const listAvailable = people.data?.available !== false;

  const entityOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of peopleList) {
      map.set(p.primary_legal_entity, p.legal_entity_name || p.primary_legal_entity);
    }
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [peopleList]);

  const managerOptions = useMemo(() => {
    const managers = peopleList.filter((p) => p.role === 'MANAGER');
    const map = new Map<string, string>();
    for (const p of managers) {
      map.set(p.id, profileDisplayName(p));
    }
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [peopleList]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return peopleList.filter((p) => {
      if (activeFilter === 'ACTIVE' && !p.is_active) return false;
      if (activeFilter === 'INACTIVE' && p.is_active) return false;
      if (entityFilter && p.primary_legal_entity !== entityFilter) return false;
      if (managerFilter && (p.manager || '') !== managerFilter) return false;

      if (!q) return true;
      const hay = `${profileDisplayName(p)} ${p.user?.email || ''} ${p.role}`.toLowerCase();
      return hay.includes(q);
    });
  }, [peopleList, query, activeFilter, entityFilter, managerFilter]);

  const openDrawer = (profile: EmployeeProfile) => {
    setSelected(profile);
    setDrawerOpen(true);
  };

  const closeDrawer = () => {
    setDrawerOpen(false);
    setSelected(null);
  };

  const openOffboardModal = () => {
    setDrawerOpen(false);
    setOffboardModalOpen(true);
  };

  const closeOffboardModal = () => {
    setOffboardModalOpen(false);
    setSelected(null);
  };

  const canUpdate = listAvailable && updateAvailable !== false;

  const handleSave = async () => {
    if (!selected) return;

    try {
      const result = await updatePerson.mutateAsync({
        profileId: selected.id,
        patch: {
          role: selected.role,
          primary_legal_entity: selected.primary_legal_entity,
          manager: selected.manager || null,
          is_it_staff: selected.is_it_staff || false,
          is_active: selected.is_active
        }
      });

      if (!result.available) {
        setUpdateAvailable(false);
        toast.error('Backend endpoint not available yet');
        return;
      }

      setUpdateAvailable(true);
      toast.success('Profile updated');
      closeDrawer();
    } catch (error) {
      toast.error(getApiError(error));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">People</h1>
          <p className="text-gray-500">Staff directory (search, filter, edit roles and reporting lines).</p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <Link to="/app/hr/approvals">
            <Button variant="primary" className="w-full sm:w-auto">Create New User</Button>
          </Link>
          <Button variant="secondary" className="w-full sm:w-auto" disabled>
            Bulk import (coming soon)
          </Button>
        </div>
      </div>

      {people.data?.available === false ? <NotAvailableBanner /> : null}

      <Card title="Search & Filters">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <Input
            label="Search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name, email, role..."
          />
          <Select
            label="Active"
            value={activeFilter}
            onChange={(e) => setActiveFilter(e.target.value as ActiveFilter)}
            options={[
              { value: 'ALL', label: 'All' },
              { value: 'ACTIVE', label: 'Active only' },
              { value: 'INACTIVE', label: 'Inactive only' }
            ]}
          />
          <Select
            label="Entity"
            value={entityFilter}
            onChange={(e) => setEntityFilter(e.target.value)}
            options={entityOptions}
            placeholder="All entities"
            disabled={!peopleList.length}
          />
          <Select
            label="Manager"
            value={managerFilter}
            onChange={(e) => setManagerFilter(e.target.value)}
            options={managerOptions}
            placeholder="All managers"
            disabled={!managerOptions.length}
          />
        </div>
      </Card>

      <Card title={`Directory (${filtered.length})`}>
        {people.isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : people.data?.available === false ? (
          <p className="py-6 text-center text-gray-500">People endpoint not available yet.</p>
        ) : filtered.length > 0 ? (
          <div className="space-y-2">
            {filtered.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => openDrawer(p)}
                className="w-full rounded-lg border border-gray-100 bg-white px-3 py-3 text-left hover:bg-gray-50"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <p className="font-semibold text-gray-900">{profileDisplayName(p)}</p>
                    <p className="mt-0.5 text-sm text-gray-500">
                      {p.legal_entity_name || 'Entity'} {p.department_name ? `• ${p.department_name}` : null}
                    </p>
                    <p className="mt-0.5 text-xs text-gray-400">
                      Manager: {p.manager_name || '—'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={p.role === 'ADMIN' ? 'orange' : p.role === 'MANAGER' ? 'blue' : 'gray'}>{p.role}</Badge>
                    <Badge variant={p.is_active ? 'green' : 'red'}>{p.is_active ? 'Active' : 'Inactive'}</Badge>
                  </div>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <p className="py-6 text-center text-gray-500">No staff match your filters.</p>
        )}
      </Card>

      <Drawer
        isOpen={drawerOpen}
        onClose={closeDrawer}
        title="Edit Staff Profile"
        size="md"
        footer={
          <>
            {selected?.is_active && (
              <Button variant="danger" onClick={openOffboardModal}>
                Offboard Employee
              </Button>
            )}
            <Button variant="ghost" onClick={closeDrawer}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={!canUpdate || updatePerson.isPending} isLoading={updatePerson.isPending}>
              Save
            </Button>
          </>
        }
      >
        {selected ? (
          <div className="space-y-4">
            {updateAvailable === false ? <NotAvailableBanner /> : null}

            <div className="rounded-lg bg-gray-50 p-3 text-sm">
              <p className="font-medium text-gray-900">{profileDisplayName(selected)}</p>
              <p className="text-gray-600">{selected.user?.email}</p>
            </div>

            <Select
              label="Role"
              value={selected.role}
              onChange={(e) => setSelected({ ...selected, role: e.target.value as UserRole })}
              options={[
                { value: 'EMPLOYEE', label: 'EMPLOYEE' },
                { value: 'MANAGER', label: 'MANAGER' },
                { value: 'ADMIN', label: 'ADMIN' }
              ]}
              disabled={!canUpdate}
            />

            <Select
              label="Company"
              value={selected.primary_legal_entity}
              onChange={(e) => setSelected({ ...selected, primary_legal_entity: e.target.value })}
              options={entityOptions}
              disabled={!canUpdate || !entityOptions.length}
            />

            <Select
              label="Manager"
              value={selected.manager || ''}
              onChange={(e) => setSelected({ ...selected, manager: e.target.value || undefined })}
              options={managerOptions}
              placeholder="No manager"
              disabled={!canUpdate}
            />

            <Select
              label="Status"
              value={selected.is_active ? 'ACTIVE' : 'INACTIVE'}
              onChange={(e) => setSelected({ ...selected, is_active: e.target.value === 'ACTIVE' })}
              options={[
                { value: 'ACTIVE', label: 'Active' },
                { value: 'INACTIVE', label: 'Inactive' }
              ]}
              disabled={!canUpdate}
            />

            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={selected.is_it_staff || false}
                onChange={(e) => setSelected({ ...selected, is_it_staff: e.target.checked })}
                disabled={!canUpdate}
                className="w-4 h-4 text-teal-600 rounded focus:ring-teal-500"
              />
              <span className="text-sm font-medium text-gray-700">IT Staff</span>
            </label>
          </div>
        ) : null}
      </Drawer>

      <OffboardModal
        isOpen={offboardModalOpen}
        onClose={closeOffboardModal}
        employee={selected}
      />
    </div>
  );
}

