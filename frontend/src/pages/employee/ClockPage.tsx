/**
 * Clock Page - Attendance Events
 */

import { useEffect, useMemo, useState } from 'react';
import {
  useAttendanceDay,
  useActiveAssignments,
  useCreateAttendanceEventOffline,
  useDeviceId,
  useGeolocation
} from '../../hooks';
import { toApiDate, formatTime } from '../../utils/format';
import { Button, Card, Modal, Select, Skeleton, Badge, Textarea } from '../../components/common';
import type { AttendanceEventType } from '../../types';
import { getApiError } from '../../api/client';

type ActiveWorkContext = {
  assignment_id: string;
  note: string;
  date: string;
  started_at: string;
};

const ACTIVE_WORK_CONTEXT_KEY = 'active_clock_work_context';

function loadActiveWorkContext(): ActiveWorkContext | null {
  try {
    const raw = localStorage.getItem(ACTIVE_WORK_CONTEXT_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<ActiveWorkContext>;
    if (
      typeof parsed.assignment_id !== 'string'
      || typeof parsed.note !== 'string'
      || typeof parsed.date !== 'string'
      || typeof parsed.started_at !== 'string'
    ) {
      localStorage.removeItem(ACTIVE_WORK_CONTEXT_KEY);
      return null;
    }
    return parsed as ActiveWorkContext;
  } catch {
    localStorage.removeItem(ACTIVE_WORK_CONTEXT_KEY);
    return null;
  }
}

function saveActiveWorkContext(context: ActiveWorkContext): void {
  localStorage.setItem(ACTIVE_WORK_CONTEXT_KEY, JSON.stringify(context));
}

function clearActiveWorkContext(): void {
  localStorage.removeItem(ACTIVE_WORK_CONTEXT_KEY);
}

export function ClockPage() {
  const today = toApiDate(new Date());
  const { data: dayData, isLoading: dayLoading } = useAttendanceDay(today);
  const { data: assignments, isLoading: assignmentsLoading } = useActiveAssignments();
  const createEvent = useCreateAttendanceEventOffline();
  const deviceId = useDeviceId();
  const { capture: captureGps, isCapturing } = useGeolocation();

  const assignmentsArray = useMemo(() => (Array.isArray(assignments) ? assignments : []), [assignments]);
  const lastUsedAssignment = localStorage.getItem('last_used_assignment_id');
  // Only use lastUsedAssignment if it exists in current assignments
  const validDefaultAssignment = assignmentsArray.find(a => a.id === lastUsedAssignment)?.id || assignmentsArray[0]?.id || '';

  const [selectedAssignment, setSelectedAssignment] = useState<string>('');
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [pendingEventType, setPendingEventType] = useState<AttendanceEventType | null>(null);
  const [gpsData, setGpsData] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [eventError, setEventError] = useState<string>('');
  const [workSummary, setWorkSummary] = useState<string>('');
  const [autoLogNotice, setAutoLogNotice] = useState<string>('');
  const [activeWorkContext, setActiveWorkContext] = useState<ActiveWorkContext | null>(() => loadActiveWorkContext());

  useEffect(() => {
    if (!selectedAssignment && validDefaultAssignment) {
      setSelectedAssignment(validDefaultAssignment);
    }
    // Clear stale localStorage if the saved assignment is no longer valid
    if (lastUsedAssignment && !assignmentsArray.find(a => a.id === lastUsedAssignment)) {
      localStorage.removeItem('last_used_assignment_id');
    }
  }, [validDefaultAssignment, selectedAssignment, assignmentsArray, lastUsedAssignment]);

  // Update digital clock every second
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const isClockedIn = dayData?.last_event_type === 'IN' || dayData?.last_event_type === 'BREAK_START';
  const canClockIn = !isClockedIn;
  const canClockOut = isClockedIn;
  const canStartBreak = isClockedIn && dayData?.last_event_type !== 'BREAK_START';
  const canEndBreak = dayData?.last_event_type === 'BREAK_START';

  useEffect(() => {
    if (!isClockedIn && activeWorkContext) {
      clearActiveWorkContext();
      setActiveWorkContext(null);
    }
  }, [isClockedIn, activeWorkContext]);

  const handleClockAction = async (type: AttendanceEventType) => {
    if (!selectedAssignment) {
      return;
    }

    if (type === 'IN') {
      setWorkSummary(activeWorkContext?.note || '');
    }

    setAutoLogNotice('');
    setEventError('');
    setPendingEventType(type);

    const location = await captureGps();
    if (location) {
      setGpsData(location);
    } else {
      setGpsData(null);
    }
    setShowConfirmModal(true);
  };

  const confirmEvent = async () => {
    if (!pendingEventType || !selectedAssignment) return;
    const eventType = pendingEventType;
    const selected = assignmentsArray.find(a => a.id === selectedAssignment);

    // Verify assignment is still valid
    if (!selected) {
      setEventError('Selected assignment is no longer available. Please select a valid assignment.');
      return;
    }

    if (eventType === 'IN' && !workSummary.trim()) {
      setEventError('Add what you are working on before clocking in.');
      return;
    }

    setEventError('');
    const clientTimestamp = new Date().toISOString();
    let result: Awaited<ReturnType<typeof createEvent.mutateAsync>>;

    try {
      result = await createEvent.mutateAsync({
        assignment_id: selectedAssignment,
        type: eventType,
        client_ts: clientTimestamp,
        lat: gpsData?.lat,
        lng: gpsData?.lng,
        accuracy_m: gpsData?.accuracy,
        device_id: deviceId,
        user_agent: navigator.userAgent,
      });
    } catch (error) {
      setEventError(getApiError(error));
      return;
    }

    if (eventType === 'IN') {
      const startedAt = result.success && result.data ? result.data.event.server_ts : clientTimestamp;
      const context: ActiveWorkContext = {
        assignment_id: selected.id,
        note: workSummary.trim(),
        date: today,
        started_at: startedAt
      };
      saveActiveWorkContext(context);
      setActiveWorkContext(context);
      setAutoLogNotice(
        result.success
          ? 'Clocked in. Work context saved for this shift.'
          : 'Clock-in queued offline. Work context saved locally.'
      );
    }

    if (eventType === 'OUT' && result.success) {
      setAutoLogNotice('Clocked out successfully.');
      clearActiveWorkContext();
      setActiveWorkContext(null);
    }

    if (eventType === 'OUT' && !result.success) {
      setAutoLogNotice('Clock-out queued offline.');
    }

    setShowConfirmModal(false);
    setGpsData(null);
    setPendingEventType(null);
    setWorkSummary('');
  };

  const getEventLabel = (type: AttendanceEventType) => {
    const labels: Record<AttendanceEventType, string> = {
      IN: 'Clock In',
      OUT: 'Clock Out',
      BREAK_START: 'Start Break',
      BREAK_END: 'End Break'
    };
    return labels[type];
  };
  const activeContextAssignment = activeWorkContext
    ? assignmentsArray.find(a => a.id === activeWorkContext.assignment_id)
    : null;

  return (
    <div className="space-y-6">
      {/* Digital Clock Card */}
      <Card className="text-center">
        <div className="py-8">
          <p className="text-slate-500 text-sm font-medium mb-2">Current Time</p>
          <p className="text-4xl font-bold tracking-tighter text-slate-900 tabular-nums sm:text-5xl">
            {currentTime.toLocaleTimeString('en-US', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
              hour12: true
            })}
          </p>
          <p className="text-slate-400 text-sm mt-2">
            {currentTime.toLocaleDateString('en-US', {
              weekday: 'long',
              year: 'numeric',
              month: 'long',
              day: 'numeric'
            })}
          </p>
        </div>
      </Card>

      {/* Clock In/Out Actions - Centered in Card */}
      <Card className="text-center">
        <h3 className="mb-6 font-semibold text-slate-900">Clock Actions</h3>
        <div className="mx-auto grid max-w-md grid-cols-1 gap-4 sm:grid-cols-2">
          <Button
            variant="primary"
            size="lg"
            disabled={!canClockIn || !selectedAssignment || createEvent.isPending || isCapturing}
            onClick={() => handleClockAction('IN')}
            className="py-4 text-base sm:text-lg"
          >
            Clock In
          </Button>
          <Button
            variant="danger"
            size="lg"
            disabled={!canClockOut || !selectedAssignment || createEvent.isPending || isCapturing}
            onClick={() => handleClockAction('OUT')}
            className="py-4 text-base sm:text-lg"
          >
            Clock Out
          </Button>
          <Button
            variant="secondary"
            size="lg"
            disabled={!canStartBreak || !selectedAssignment || createEvent.isPending || isCapturing}
            onClick={() => handleClockAction('BREAK_START')}
            className="py-4 text-base sm:text-lg"
          >
            Start Break
          </Button>
          <Button
            variant="success"
            size="lg"
            disabled={!canEndBreak || !selectedAssignment || createEvent.isPending || isCapturing}
            onClick={() => handleClockAction('BREAK_END')}
            className="py-4 text-base sm:text-lg"
          >
            End Break
          </Button>
        </div>
        {autoLogNotice ? (
          <div className="mx-auto mt-4 max-w-xl rounded-lg border border-aqua-200 bg-aqua-50 p-3 text-left text-sm text-aqua-800">
            {autoLogNotice}
          </div>
        ) : null}
      </Card>

      {/* Assignment Selection */}
      <Card>
        <label className="mb-2 block text-sm font-medium text-slate-700">Select Assignment</label>
        {assignmentsLoading ? (
          <Skeleton className="h-10 w-full" />
        ) : assignmentsArray.length > 0 ? (
          <Select
            value={selectedAssignment}
            onChange={(e) => setSelectedAssignment(e.target.value)}
            options={assignmentsArray.map((assignment) => ({
              value: assignment.id,
              label: `${assignment.client_name} - ${assignment.project_name} (${assignment.legal_entity_name})`
            }))}
          />
        ) : (
          <p className="text-yellow-700">No active assignments found. Please contact your manager.</p>
        )}
        {activeWorkContext ? (
          <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
            <p className="font-medium text-slate-900">Active Work Context</p>
            <p className="mt-1">
              {activeContextAssignment
                ? `${activeContextAssignment.client_name} - ${activeContextAssignment.project_name}`
                : 'Assignment selected at clock-in'}
            </p>
            <p className="mt-1 text-slate-600">{activeWorkContext.note}</p>
          </div>
        ) : null}
      </Card>

      {/* Today's Events */}
      <Card>
        <h3 className="mb-4 font-semibold text-slate-900">Today's Events</h3>
        {dayLoading ? (
          <Skeleton className="h-20 w-full" />
        ) : dayData?.events && dayData.events.length > 0 ? (
            <div className="space-y-2">
              {dayData.events.map((event) => (
              <div key={event.id} className="flex flex-col gap-2 border-b border-slate-100 py-3 last:border-0 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium text-slate-900">{event.type.replace('_', ' ')}</p>
                  <p className="text-sm text-slate-500">{formatTime(event.server_ts)}</p>
                </div>
                {event.status === 'FLAGGED' ? <Badge variant="red">Flagged</Badge> : null}
              </div>
            ))}
          </div>
        ) : (
          <p className="py-4 text-center text-slate-500">No events recorded today</p>
        )}
      </Card>

      {/* Confirmation Modal */}
      <Modal
        isOpen={showConfirmModal}
        onClose={() => {
          setShowConfirmModal(false);
          setGpsData(null);
          setPendingEventType(null);
          setEventError('');
          setWorkSummary('');
        }}
        title="Confirm Clock Event"
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => {
                setShowConfirmModal(false);
                setGpsData(null);
                setPendingEventType(null);
                setEventError('');
                setWorkSummary('');
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={confirmEvent}
              disabled={createEvent.isPending || (pendingEventType === 'IN' && !workSummary.trim())}
            >
              {createEvent.isPending ? 'Recording...' : 'Confirm'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-slate-700">
            You are about to record: <strong className="text-slate-900">{getEventLabel(pendingEventType || 'IN')}</strong>
          </p>

          {pendingEventType === 'IN' ? (
            <Textarea
              label="What are you working on?"
              rows={3}
              value={workSummary}
              onChange={(e) => setWorkSummary(e.target.value)}
              placeholder="Describe the work you are starting (required)"
              required
            />
          ) : null}

          {pendingEventType === 'OUT' && activeWorkContext ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-sm font-medium text-slate-900">Saved Work Context</p>
              <p className="mt-1 text-sm text-slate-700">{activeWorkContext.note}</p>
            </div>
          ) : null}

          {gpsData ? (
            <div className="rounded-lg border border-aqua-200 bg-aqua-50 p-3">
              <p className="mb-1 text-sm font-medium text-aqua-800">GPS Captured</p>
              <p className="text-sm text-aqua-700">
                {gpsData.lat.toFixed(6)}, {gpsData.lng.toFixed(6)}
              </p>
              <p className="mt-1 text-xs text-aqua-600">Accuracy: +/- {gpsData.accuracy}m</p>
            </div>
          ) : (
            <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-3">
              <p className="mb-1 text-sm font-medium text-yellow-800">GPS Not Available</p>
              <p className="text-sm text-yellow-700">Proceeding without location will flag this event.</p>
            </div>
          )}
          {eventError ? (
            <div className="rounded-lg border border-coral-200 bg-coral-50 p-3 text-sm text-coral-700">
              {eventError}
            </div>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}
