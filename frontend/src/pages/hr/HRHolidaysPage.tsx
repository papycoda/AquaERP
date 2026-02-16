/**
 * HR Holidays Page
 */

import { useMemo, useState } from 'react';
import { Button, Card, Input, Modal, NotAvailableBanner, Select, Skeleton } from '../../components/common';
import {
  useHrCreateHoliday,
  useHrDeleteHoliday,
  useHrHolidayImpact,
  useHrHolidays,
  useHrImportHolidays,
  useHrLegalEntities,
  useHrUpdateHoliday
} from '../../hooks';
import { getApiError } from '../../api/client';
import { formatFullDate } from '../../utils/format';
import { useToast } from '../../components/common/Toast';
import type { Holiday } from '../../types';

type HolidayFormState = {
  date: string;
  name: string;
  country_code: string;
  is_public: boolean;
  legal_entity: string;
};

function getDefaultYear(): number {
  return new Date().getFullYear();
}

export function HRHolidaysPage() {
  const toast = useToast();
  const [year, setYear] = useState<string>(String(getDefaultYear()));
  const [legalEntityFilter, setLegalEntityFilter] = useState<string>('');
  const [query, setQuery] = useState<string>('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingHoliday, setEditingHoliday] = useState<Holiday | null>(null);
  const [formData, setFormData] = useState<HolidayFormState>({
    date: '',
    name: '',
    country_code: 'NG',
    is_public: true,
    legal_entity: ''
  });

  const [importYear, setImportYear] = useState<string>(String(getDefaultYear()));
  const [importCountryCode, setImportCountryCode] = useState<string>('NG');
  const [importLegalEntity, setImportLegalEntity] = useState<string>('');

  const [impactStartDate, setImpactStartDate] = useState<string>(`${getDefaultYear()}-01-01`);
  const [impactEndDate, setImpactEndDate] = useState<string>(`${getDefaultYear()}-12-31`);
  const [impactLegalEntity, setImpactLegalEntity] = useState<string>('');

  const legalEntities = useHrLegalEntities();
  const holidays = useHrHolidays(Number(year) || getDefaultYear(), legalEntityFilter || undefined);
  const impact = useHrHolidayImpact(impactStartDate, impactEndDate, impactLegalEntity || undefined);

  const createHoliday = useHrCreateHoliday();
  const updateHoliday = useHrUpdateHoliday();
  const deleteHoliday = useHrDeleteHoliday();
  const importHolidays = useHrImportHolidays();

  const legalEntityList = useMemo(
    () => (legalEntities.data?.available ? legalEntities.data.data : []),
    [legalEntities.data]
  );
  const holidayList = useMemo(
    () => (holidays.data?.available ? holidays.data.data : []),
    [holidays.data]
  );

  const filteredHolidays = useMemo(() => {
    const q = query.trim().toLowerCase();
    return holidayList.filter((holiday) => {
      if (!q) return true;
      const haystack = `${holiday.name} ${holiday.country_code} ${holiday.legal_entity_name || 'org-wide'}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [holidayList, query]);

  const legalEntityFilterOptions = [
    { value: '', label: 'All legal entities' },
    ...legalEntityList.map((entity) => ({
      value: entity.id,
      label: `${entity.name} (${entity.code})`
    }))
  ];

  const legalEntityFormOptions = [
    { value: '', label: 'Org-wide holiday' },
    ...legalEntityList.map((entity) => ({
      value: entity.id,
      label: `${entity.name} (${entity.code})`
    }))
  ];

  const resetForm = () => {
    setFormData({
      date: '',
      name: '',
      country_code: 'NG',
      is_public: true,
      legal_entity: ''
    });
    setEditingHoliday(null);
  };

  const openCreateModal = () => {
    resetForm();
    setModalOpen(true);
  };

  const openEditModal = (holiday: Holiday) => {
    setEditingHoliday(holiday);
    setFormData({
      date: holiday.date,
      name: holiday.name,
      country_code: holiday.country_code,
      is_public: holiday.is_public,
      legal_entity: holiday.legal_entity || ''
    });
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    resetForm();
  };

  const handleSaveHoliday = async () => {
    if (!formData.date || !formData.name.trim()) return;

    const payload = {
      date: formData.date,
      name: formData.name.trim(),
      country_code: formData.country_code.trim().toUpperCase(),
      is_public: formData.is_public,
      legal_entity: formData.legal_entity || null
    };

    try {
      if (editingHoliday) {
        const result = await updateHoliday.mutateAsync({ id: editingHoliday.id, patch: payload });
        if (!result.available) {
          toast.error('Holiday update endpoint is not available');
          return;
        }
        toast.success('Holiday updated');
      } else {
        const result = await createHoliday.mutateAsync(payload);
        if (!result.available) {
          toast.error('Holiday creation endpoint is not available');
          return;
        }
        toast.success('Holiday added');
      }

      closeModal();
    } catch (error) {
      toast.error(getApiError(error));
    }
  };

  const handleDeleteHoliday = async (holiday: Holiday) => {
    const confirmed = window.confirm(`Delete holiday "${holiday.name}" on ${holiday.date}?`);
    if (!confirmed) return;

    try {
      const result = await deleteHoliday.mutateAsync(holiday.id);
      if (!result.available) {
        toast.error('Holiday delete endpoint is not available');
        return;
      }
      toast.success('Holiday deleted');
    } catch (error) {
      toast.error(getApiError(error));
    }
  };

  const handleImport = async () => {
    const parsedYear = Number(importYear);
    if (!Number.isFinite(parsedYear) || parsedYear < 2000 || parsedYear > 2100) return;

    try {
      const result = await importHolidays.mutateAsync({
        year: parsedYear,
        country_code: importCountryCode.trim().toUpperCase(),
        legal_entity: importLegalEntity || null
      });
      if (!result.available) {
        toast.error('Holiday import endpoint is not available');
        return;
      }

      const data = result.data as {
        created_count?: number;
        updated_count?: number;
        existing_count?: number;
      };
      toast.success(
        `Imported. Created: ${data.created_count || 0}, Updated: ${data.updated_count || 0}, Existing: ${data.existing_count || 0}`
      );
    } catch (error) {
      toast.error(getApiError(error));
    }
  };

  const impactData = impact.data?.available ? impact.data.data : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Holidays</h1>
        <p className="text-gray-500">Add, edit, import, and analyze holidays by legal entity.</p>
      </div>

      {holidays.data?.available === false ? (
        <NotAvailableBanner
          title="Holiday management endpoints unavailable"
          description="The backend does not expose holiday endpoints in this environment."
        />
      ) : null}

      <Card
        title="Controls"
        action={
          <Button size="sm" onClick={openCreateModal}>
            Add Holiday
          </Button>
        }
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <Input
            label="Year"
            type="number"
            min={2000}
            max={2100}
            value={year}
            onChange={(e) => setYear(e.target.value)}
          />
          <Select
            label="Legal Entity"
            value={legalEntityFilter}
            onChange={(e) => setLegalEntityFilter(e.target.value)}
            options={legalEntityFilterOptions}
          />
          <Input
            label="Search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Holiday name or country..."
          />
          <div className="rounded-lg bg-gray-50 px-4 py-3 text-sm">
            <p className="text-gray-500">Showing</p>
            <p className="font-semibold text-gray-900">{filteredHolidays.length} holidays</p>
          </div>
        </div>
      </Card>

      <Card title="Import Regional Calendar">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
          <Input
            label="Year"
            type="number"
            min={2000}
            max={2100}
            value={importYear}
            onChange={(e) => setImportYear(e.target.value)}
          />
          <Input
            label="Country Code"
            maxLength={2}
            value={importCountryCode}
            onChange={(e) => setImportCountryCode(e.target.value.toUpperCase())}
            placeholder="NG"
          />
          <Select
            label="Scope"
            value={importLegalEntity}
            onChange={(e) => setImportLegalEntity(e.target.value)}
            options={legalEntityFormOptions}
          />
          <div className="md:col-span-2 flex items-end">
            <Button onClick={handleImport} isLoading={importHolidays.isPending}>
              Import Calendar
            </Button>
          </div>
        </div>
      </Card>

      <Card title="Holiday Impact Analysis">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <Input
            label="Start Date"
            type="date"
            value={impactStartDate}
            onChange={(e) => setImpactStartDate(e.target.value)}
          />
          <Input
            label="End Date"
            type="date"
            value={impactEndDate}
            onChange={(e) => setImpactEndDate(e.target.value)}
          />
          <Select
            label="Legal Entity"
            value={impactLegalEntity}
            onChange={(e) => setImpactLegalEntity(e.target.value)}
            options={legalEntityFormOptions}
          />
          <div className="rounded-lg bg-gray-50 px-4 py-3 text-sm">
            <p className="text-gray-500">Holiday Days</p>
            <p className="font-semibold text-gray-900">
              {impactData ? impactData.holiday_days : '-'}
            </p>
          </div>
        </div>

        {impact.isLoading ? (
          <div className="mt-4 space-y-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : impact.data?.available === false ? (
          <div className="mt-4">
            <NotAvailableBanner description="Holiday impact endpoint is not available in this backend." />
          </div>
        ) : impactData ? (
          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-5">
            <div className="rounded-lg border border-gray-100 bg-white p-3">
              <p className="text-xs text-gray-500">Attendance Events</p>
              <p className="text-lg font-semibold">{impactData.attendance_events_on_holidays}</p>
            </div>
            <div className="rounded-lg border border-gray-100 bg-white p-3">
              <p className="text-xs text-gray-500">Worklog Entries</p>
              <p className="text-lg font-semibold">{impactData.worklog_entries_on_holidays}</p>
            </div>
            <div className="rounded-lg border border-gray-100 bg-white p-3">
              <p className="text-xs text-gray-500">Approved Leave</p>
              <p className="text-lg font-semibold">{impactData.approved_leave_requests_overlapping}</p>
            </div>
            <div className="rounded-lg border border-gray-100 bg-white p-3">
              <p className="text-xs text-gray-500">Pending Leave</p>
              <p className="text-lg font-semibold">{impactData.pending_leave_requests_overlapping}</p>
            </div>
            <div className="rounded-lg border border-gray-100 bg-white p-3">
              <p className="text-xs text-gray-500">Impacted Employees</p>
              <p className="text-lg font-semibold">{impactData.impacted_employees}</p>
            </div>
          </div>
        ) : null}
      </Card>

      <Card title="Holidays">
        {holidays.isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : holidays.data?.available === false ? (
          <p className="py-6 text-center text-gray-500">Holiday endpoints are not available.</p>
        ) : filteredHolidays.length > 0 ? (
          <div className="space-y-2">
            {filteredHolidays.map((holiday) => (
              <div key={holiday.id} className="rounded-lg border border-gray-100 bg-white p-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-gray-900">{holiday.name}</p>
                    <p className="text-sm text-gray-600">
                      {formatFullDate(holiday.date)} | {holiday.country_code} |{' '}
                      {holiday.legal_entity_name || 'Org-wide'}
                    </p>
                    <p className="mt-1 text-xs text-gray-500">
                      Source: {holiday.source} | Public: {holiday.is_public ? 'Yes' : 'No'} | Override:{' '}
                      {holiday.is_override ? 'Yes' : 'No'}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => openEditModal(holiday)}>
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => handleDeleteHoliday(holiday)}
                      isLoading={deleteHoliday.isPending}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="py-6 text-center text-gray-500">No holidays match your filters.</p>
        )}
      </Card>

      <Modal
        isOpen={modalOpen}
        onClose={closeModal}
        title={editingHoliday ? 'Edit Holiday' : 'Add Holiday'}
        footer={
          <>
            <Button variant="ghost" onClick={closeModal}>
              Cancel
            </Button>
            <Button
              onClick={handleSaveHoliday}
              isLoading={createHoliday.isPending || updateHoliday.isPending}
              disabled={!formData.date || !formData.name.trim()}
            >
              Save
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="Date"
            type="date"
            value={formData.date}
            onChange={(e) => setFormData((prev) => ({ ...prev, date: e.target.value }))}
          />
          <Input
            label="Name"
            value={formData.name}
            onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
            placeholder="e.g. Democracy Day"
          />
          <Input
            label="Country Code"
            maxLength={2}
            value={formData.country_code}
            onChange={(e) => setFormData((prev) => ({ ...prev, country_code: e.target.value.toUpperCase() }))}
          />
          <Select
            label="Legal Entity Scope"
            value={formData.legal_entity}
            onChange={(e) => setFormData((prev) => ({ ...prev, legal_entity: e.target.value }))}
            options={legalEntityFormOptions}
          />
          <Select
            label="Public Holiday"
            value={formData.is_public ? 'true' : 'false'}
            onChange={(e) => setFormData((prev) => ({ ...prev, is_public: e.target.value === 'true' }))}
            options={[
              { value: 'true', label: 'Yes' },
              { value: 'false', label: 'No' }
            ]}
          />
        </div>
      </Modal>
    </div>
  );
}
