/**
 * Clock Page - Attendance Events
 */

import { useEffect, useState } from 'react';
import {
  useAttendanceDay,
  useActiveAssignments,
  useCreateAttendanceEventOffline,
  useDeviceId,
  useGeolocation
} from '../../hooks';
import { toApiDate, formatTime } from '../../utils/format';
import { Button, Card, Modal, Select, Skeleton, Badge } from '../../components/common';
import type { AttendanceEventType } from '../../types';
import { getApiError } from '../../api/client';

export function ClockPage() {
  const today = toApiDate(new Date());
  const { data: dayData, isLoading: dayLoading } = useAttendanceDay(today);
  const { data: assignments, isLoading: assignmentsLoading } = useActiveAssignments();
  const createEvent = useCreateAttendanceEventOffline();
  const deviceId = useDeviceId();
  const { capture: captureGps, isCapturing } = useGeolocation();

  const assignmentsArray = Array.isArray(assignments) ? assignments : [];
  const lastUsedAssignment = localStorage.getItem('last_used_assignment_id');
  // Only use lastUsedAssignment if it exists in current assignments
  const validDefaultAssignment = assignmentsArray.find(a => a.id === lastUsedAssignment)?.id || assignmentsArray[0]?.id || '';

  const [selectedAssignment, setSelectedAssignment] = useState<string>('');
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [pendingEventType, setPendingEventType] = useState<AttendanceEventType | null>(null);
  const [gpsData, setGpsData] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [eventError, setEventError] = useState<string>('');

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

  const handleClockAction = async (type: AttendanceEventType) => {
    if (!selectedAssignment) {
      return;
    }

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

    // Verify assignment is still valid
    if (!assignmentsArray.find(a => a.id === selectedAssignment)) {
      setEventError('Selected assignment is no longer available. Please select a valid assignment.');
      return;
    }

    setEventError('');
    try {
      await createEvent.mutateAsync({
        assignment_id: selectedAssignment,
        type: pendingEventType,
        client_ts: new Date().toISOString(),
        lat: gpsData?.lat,
        lng: gpsData?.lng,
        accuracy_m: gpsData?.accuracy,
        device_id: deviceId,
        user_agent: navigator.userAgent
      });
    } catch (error) {
      setEventError(getApiError(error));
      return;
    }

    setShowConfirmModal(false);
    setGpsData(null);
    setPendingEventType(null);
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

  return (
    <div className="space-y-6">
      {/* Digital Clock Card */}
      <Card className="text-center">
        <div className="py-8">
          <p className="text-slate-500 text-sm font-medium mb-2">Current Time</p>
          <p className="text-5xl font-bold tracking-tighter text-slate-900 tabular-nums">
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
        <div className="grid grid-cols-2 gap-4 max-w-md mx-auto">
          <Button
            variant="primary"
            size="lg"
            disabled={!canClockIn || !selectedAssignment || createEvent.isPending || isCapturing}
            onClick={() => handleClockAction('IN')}
            className="py-4 text-lg"
          >
            Clock In
          </Button>
          <Button
            variant="danger"
            size="lg"
            disabled={!canClockOut || !selectedAssignment || createEvent.isPending || isCapturing}
            onClick={() => handleClockAction('OUT')}
            className="py-4 text-lg"
          >
            Clock Out
          </Button>
          <Button
            variant="secondary"
            size="lg"
            disabled={!canStartBreak || !selectedAssignment || createEvent.isPending || isCapturing}
            onClick={() => handleClockAction('BREAK_START')}
            className="py-4 text-lg"
          >
            Start Break
          </Button>
          <Button
            variant="success"
            size="lg"
            disabled={!canEndBreak || !selectedAssignment || createEvent.isPending || isCapturing}
            onClick={() => handleClockAction('BREAK_END')}
            className="py-4 text-lg"
          >
            End Break
          </Button>
        </div>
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
      </Card>

      {/* Today's Events */}
      <Card>
        <h3 className="mb-4 font-semibold text-slate-900">Today's Events</h3>
        {dayLoading ? (
          <Skeleton className="h-20 w-full" />
        ) : dayData?.events && dayData.events.length > 0 ? (
          <div className="space-y-2">
            {dayData.events.map((event) => (
              <div key={event.id} className="flex items-center justify-between border-b border-slate-100 py-3 last:border-0">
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
              }}
            >
              Cancel
            </Button>
            <Button onClick={confirmEvent} disabled={createEvent.isPending}>
              {createEvent.isPending ? 'Recording...' : 'Confirm'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-slate-700">
            You are about to record: <strong className="text-slate-900">{getEventLabel(pendingEventType || 'IN')}</strong>
          </p>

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
