/**
 * FlightsCard - Inline editable table for weekly flight bookings
 */

import { useEffect, useState } from 'react';
import { Button, Card, Input, Select } from '../common';
import { useWeeklyFlights, useSaveWeeklyFlights, useDeleteFlight } from '../../hooks';
import { getApiError } from '../../api/client';
import { useToast } from '../common/Toast';
import type { WeeklyFlight } from '../../types';

interface FlightsCardProps {
  weekStart: string;
  employees: Array<{ id: string; full_name?: string }>;
}

function extractFlights(payload: unknown): WeeklyFlight[] {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload as WeeklyFlight[];

  if (typeof payload === 'object') {
    const record = payload as {
      flights?: unknown;
      results?: unknown;
    };

    if (Array.isArray(record.flights)) {
      return record.flights as WeeklyFlight[];
    }

    if (Array.isArray(record.results)) {
      return record.results as WeeklyFlight[];
    }
  }

  return [];
}

export function FlightsCard({ weekStart, employees }: FlightsCardProps) {
  const toast = useToast();
  const { data, isLoading } = useWeeklyFlights(weekStart);
  const saveFlights = useSaveWeeklyFlights();
  const deleteFlight = useDeleteFlight();

  const flights = data?.available ? extractFlights(data.data) : [];

  const [rows, setRows] = useState<Array<WeeklyFlight>>(
    flights.length > 0 ? flights : [emptyFlight()]
  );
  const [hasUnsaved, setHasUnsaved] = useState(false);

  useEffect(() => {
    if (hasUnsaved) return;
    const nextFlights = data?.available ? extractFlights(data.data) : [];
    setRows(nextFlights.length > 0 ? nextFlights : [emptyFlight()]);
  }, [data, hasUnsaved, weekStart]);

  function emptyFlight(): WeeklyFlight {
    return {
      week_start: weekStart,
      employee_id: '',
      employee_name: '',
      destination: '',
      cost: 0
    };
  }

  function updateRow(index: number, field: keyof WeeklyFlight, value: string | number) {
    const updated = [...rows];
    updated[index] = { ...updated[index], [field]: value };
    setRows(updated);
    setHasUnsaved(true);
  }

  function addRow() {
    setRows([...rows, emptyFlight()]);
    setHasUnsaved(true);
  }

  function removeRow(index: number) {
    const flight = rows[index];
    if (flight.id) {
      deleteFlight.mutate(flight.id, {
        onSuccess: () => {
          const updated = rows.filter((_, i) => i !== index);
          setRows(updated.length > 0 ? updated : [emptyFlight()]);
          setHasUnsaved(false);
          toast.success('Flight removed');
        },
        onError: () => {
          toast.error('Failed to remove flight');
        }
      });
    } else {
      const updated = rows.filter((_, i) => i !== index);
      setRows(updated.length > 0 ? updated : [emptyFlight()]);
      setHasUnsaved(true);
    }
  }

  function handleSave() {
    const validFlights = rows.filter(
      f => f.employee_id && f.destination && f.cost > 0
    );

    saveFlights.mutate(
      { weekStart, flights: validFlights as Omit<WeeklyFlight, 'id'>[] },
      {
        onSuccess: (result) => {
          if (result.available) {
            const savedFlights = extractFlights(result.data);
            setRows(savedFlights.length > 0 ? savedFlights : [emptyFlight()]);
            setHasUnsaved(false);
            toast.success('Flight bookings saved');
          } else {
            toast.error('Flight bookings endpoint not available');
          }
        },
        onError: (error) => {
          toast.error(getApiError(error));
        }
      }
    );
  }

  const employeeOptions = employees.map(e => ({
    value: e.id,
    label: e.full_name || e.id
  }));

  return (
    <Card title="Flight Bookings" action={<Button size="sm" onClick={addRow}>+ Add Flight</Button>}>
      {isLoading ? (
        <div className="text-center py-4 text-gray-500">Loading...</div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Employee</th>
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Destination</th>
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Cost</th>
                  <th className="px-4 py-2 w-10"></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={row.id || index} className="border-b border-gray-100">
                    <td className="px-4 py-2">
                      <Select
                        value={row.employee_id}
                        onChange={(e) => updateRow(index, 'employee_id', e.target.value)}
                        options={[
                          { value: '', label: 'Select employee...' },
                          ...employeeOptions
                        ]}
                      />
                    </td>
                    <td className="px-4 py-2">
                      <Input
                        value={row.destination}
                        onChange={(e) => updateRow(index, 'destination', e.target.value)}
                        placeholder="Enter destination..."
                      />
                    </td>
                    <td className="px-4 py-2">
                      <Input
                        type="number"
                        value={row.cost || ''}
                        onChange={(e) => updateRow(index, 'cost', parseFloat(e.target.value) || 0)}
                        placeholder="₦0"
                      />
                    </td>
                    <td className="px-4 py-2">
                      <button
                        onClick={() => removeRow(index)}
                        className="text-gray-400 hover:text-red-500"
                      >
                        🗑
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {hasUnsaved && (
            <div className="mt-4 flex justify-end">
              <Button
                onClick={handleSave}
                isLoading={saveFlights.isPending}
              >
                Save Changes
              </Button>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
