/**
 * Worklog Page - Weekly Work Log Entries
 */

import { useState } from 'react';
import { useWorklogWeek, useAttendanceWeek, useActiveAssignments, useCreateWorklogEntry, useWeekPicker } from '../../hooks';
import { formatDate, toApiDate, formatMinutes } from '../../utils/format';
import { Card, Button, Input, Textarea, Select, Modal, Skeleton, Badge } from '../../components/common';
import type { WorkLogDay, AttendanceDay, WorkLogEntry } from '../../types';

export function WorklogPage() {
  const { currentWeek, goToPreviousWeek, goToNextWeek, goToToday, isCurrentWeek, weekDates, weekStartString } = useWeekPicker();
  const { data: worklogData, isLoading: worklogLoading } = useWorklogWeek(weekStartString);
  const { data: attendanceData, isLoading: attendanceLoading } = useAttendanceWeek(weekStartString);
  const { data: assignments } = useActiveAssignments();
  const createEntry = useCreateWorklogEntry();

  const [showModal, setShowModal] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [formData, setFormData] = useState({
    assignment_id: '',
    project_id: '',
    task_id: '',
    minutes: '',
    note: ''
  });

  const openModal = (dateStr: string) => {
    setSelectedDate(dateStr);
    const firstAssignmentId = Array.isArray(assignments) ? assignments[0]?.id : '';
    setFormData({
      assignment_id: firstAssignmentId || '',
      project_id: '',
      task_id: '',
      minutes: '',
      note: ''
    });
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.assignment_id || !formData.project_id || !formData.minutes) return;

    try {
      await createEntry.mutateAsync({
        assignment_id: formData.assignment_id,
        project_id: formData.project_id,
        date: selectedDate,
        task_id: formData.task_id || undefined,
        minutes: parseInt(formData.minutes),
        note: formData.note || undefined
      });
      setShowModal(false);
    } catch {
      // The mutation error is surfaced via query error states/toasts in consuming views.
    }
  };

  // Combine attendance and worklog data by day
  const combinedData = weekDates.map(date => {
    const dateStr = toApiDate(date);
    const worklogDay = (worklogData?.days || []).find((d: WorkLogDay) => d.date === dateStr);
    const attendanceDay = (attendanceData?.days || []).find((d: AttendanceDay) => d.date === dateStr);

    return {
      date,
      dateStr,
      worklogDay,
      attendanceDay
    };
  });

  return (
    <div className="space-y-6">
      {/* Week Picker */}
      <Card>
        <div className="flex items-center justify-between">
          <Button variant="ghost" onClick={goToPreviousWeek}>← Previous</Button>
          <div className="text-center">
            <button onClick={goToToday} className="text-sm text-gray-500 hover:text-gray-700">
              {formatDate(currentWeek)} - {formatDate(new Date(currentWeek.getTime() + 6 * 24 * 60 * 60 * 1000))}
            </button>
            {!isCurrentWeek && (
              <button onClick={goToToday} className="block text-sm text-primary-600 hover:underline mt-1">
                Go to today
              </button>
            )}
          </div>
          <Button variant="ghost" onClick={goToNextWeek} disabled={isCurrentWeek}>Next →</Button>
        </div>
      </Card>

      {/* Daily Entries */}
      <div className="space-y-3">
        {worklogLoading || attendanceLoading ? (
          <>
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
          </>
        ) : (
          combinedData.map(({ date, dateStr, worklogDay, attendanceDay }) => {
            const attendanceMins = attendanceDay?.minutes_worked || 0;
            const worklogMins = worklogDay?.total_minutes || 0;
            const hasDiscrepancy = worklogMins > attendanceMins && attendanceMins > 0;

            return (
              <Card key={dateStr} className={!hasDiscrepancy ? '' : 'border-yellow-300 bg-yellow-50/30'}>
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h4 className="font-semibold">{formatDate(date)}</h4>
                    <div className="flex gap-4 mt-1 text-sm">
                      <span className="text-gray-500">
                        Attendance: <strong className="text-gray-700">{formatMinutes(attendanceMins)}</strong>
                      </span>
                      <span className="text-gray-500">
                        Worklog: <strong className="text-gray-700">{formatMinutes(worklogMins)}</strong>
                      </span>
                    </div>
                    {hasDiscrepancy && (
                      <Badge variant="yellow" className="mt-2">Worklog exceeds attendance</Badge>
                    )}
                  </div>
                  <Button size="sm" onClick={() => openModal(dateStr)}>
                    + Add Entry
                  </Button>
                </div>

                {worklogDay?.entries && worklogDay.entries.length > 0 ? (
                  <div className="space-y-2 mt-3 pt-3 border-t border-gray-100">
                    {worklogDay.entries.map((entry: WorkLogEntry) => (
                      <div key={entry.id} className="text-sm bg-gray-50 rounded-lg p-2">
                        <div className="flex justify-between">
                          <span className="font-medium">{entry.project_name || entry.project_details?.name || 'Project'}</span>
                          <span className="font-medium">{entry.minutes}m</span>
                        </div>
                        {entry.note && <p className="text-gray-500 mt-1">{entry.note}</p>}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-gray-400 mt-2">No work log entries</p>
                )}
              </Card>
            );
          }
        ))}
      </div>

      {/* Add Entry Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title="Add Work Log Entry"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowModal(false)}>Cancel</Button>
            <Button onClick={handleSubmit} disabled={createEntry.isPending}>
              {createEntry.isPending ? 'Saving...' : 'Save Entry'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Date"
            value={selectedDate ? formatDate(new Date(selectedDate)) : ''}
            disabled
          />

          <Select
            label="Assignment"
            value={formData.assignment_id}
            onChange={(e) => setFormData({ ...formData, assignment_id: e.target.value, project_id: '' })}
            options={(Array.isArray(assignments) ? assignments : []).map(a => ({
              value: a.id,
              label: `${a.client_name} - ${a.project_name}`
            }))}
            required
          />

          <Select
            label="Project"
            value={formData.project_id}
            onChange={(e) => setFormData({ ...formData, project_id: e.target.value })}
            options={Array.isArray(assignments) 
              ? (assignments.find(a => a.id === formData.assignment_id)
                ? [{
                  value: assignments.find(a => a.id === formData.assignment_id)!.project,
                  label: assignments.find(a => a.id === formData.assignment_id)!.project_name || ''
                }] : [])
              : []
            }
            placeholder="Select a project"
            required
          />

          <Input
            label="Minutes"
            type="number"
            min="1"
            max="1440"
            value={formData.minutes}
            onChange={(e) => setFormData({ ...formData, minutes: e.target.value })}
            placeholder="e.g., 60"
            required
          />

          <Textarea
            label="Note (optional)"
            rows={3}
            value={formData.note}
            onChange={(e) => setFormData({ ...formData, note: e.target.value })}
            placeholder="What did you work on?"
          />
        </form>
      </Modal>
    </div>
  );
}
