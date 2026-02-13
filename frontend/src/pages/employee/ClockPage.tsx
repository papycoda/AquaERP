/**
 * Clock Page - Attendance Events
 */

import { useState } from 'react';
import { useAttendanceDay, useActiveAssignments, useCreateAttendanceEventOffline, useDeviceId, useGeolocation } from '../../hooks';
import { toApiDate, formatTime } from '../../utils/format';
import { Button, Card, Modal, Select, Skeleton, Badge } from '../../components/common';
import type { AttendanceEventType } from '../../types';

export function ClockPage() {
  const today = toApiDate(new Date());
  const { data: dayData, isLoading: dayLoading } = useAttendanceDay(today);
  const { data: assignments, isLoading: assignmentsLoading } = useActiveAssignments();
  const createEvent = useCreateAttendanceEventOffline();
  const deviceId = useDeviceId();
  const { capture: captureGps, isCapturing: gpsCapturing } = useGeolocation();

  const [selectedAssignment, setSelectedAssignment] = useState<string>('');
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [pendingEventType, setPendingEventType] = useState<AttendanceEventType | null>(null);
  const [gpsData, setGpsData] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);

  // Get last used assignment
  const lastUsedAssignment = localStorage.getItem('last_used_assignment_id');
  const defaultAssignment = lastUsedAssignment || assignments?.[0]?.id || '';

  // Initialize selected assignment
  if (selectedAssignment === '' && defaultAssignment) {
    setSelectedAssignment(defaultAssignment);
  }

  const isClockedIn = dayData?.last_event_type === 'IN' || dayData?.last_event_type === 'BREAK_START';
  const canClockIn = !isClockedIn;
  const canClockOut = isClockedIn;
  const canStartBreak = isClockedIn && dayData?.last_event_type !== 'BREAK_START';
  const canEndBreak = dayData?.last_event_type === 'BREAK_START';

  const handleClockAction = async (type: AttendanceEventType) => {
    if (!selectedAssignment) {
      return;
    }

    setPendingEventType(type);
    setGpsError(null);

    // Capture GPS
    const location = await captureGps();

    if (location) {
      setGpsData(location);
      setShowConfirmModal(true);
    } else {
      // GPS failed - show confirm modal with warning
      setGpsData(null);
      setShowConfirmModal(true);
    }
  };

  const confirmEvent = async () => {
    if (!pendingEventType || !selectedAssignment) return;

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
      {/* Assignment Selector */}
      <Card>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Select Assignment
        </label>
        {assignmentsLoading ? (
          <Skeleton className="h-10 w-full" />
        ) : assignments && assignments.length > 0 ? (
          <Select
            value={selectedAssignment}
            onChange={(e) => setSelectedAssignment(e.target.value)}
            options={assignments.map(a => ({
              value: a.id,
              label: `${a.client_name} – ${a.project_name} (${a.legal_entity_name})`
            }))}
          />
        ) : (
          <p className="text-yellow-600">No active assignments found. Please contact your manager.</p>
        )}
      </Card>

      {/* Clock Actions */}
      <Card>
        <h3 className="font-semibold mb-4">Clock Actions</h3>
        <div className="grid grid-cols-2 gap-3">
          <Button
            variant={canClockIn ? 'primary' : 'ghost'}
            size="lg"
            disabled={!canClockIn || !selectedAssignment || createEvent.isPending}
            onClick={() => handleClockAction('IN')}
          >
            ⏰ Clock In
          </Button>
          <Button
            variant={canClockOut ? 'danger' : 'ghost'}
            size="lg"
            disabled={!canClockOut || !selectedAssignment || createEvent.isPending}
            onClick={() => handleClockAction('OUT')}
          >
            🏁 Clock Out
          </Button>
          <Button
            variant={canStartBreak ? 'secondary' : 'ghost'}
            size="lg"
            disabled={!canStartBreak || !selectedAssignment || createEvent.isPending}
            onClick={() => handleClockAction('BREAK_START')}
          >
            ☕ Break Start
          </Button>
          <Button
            variant={canEndBreak ? 'success' : 'ghost'}
            size="lg"
            disabled={!canEndBreak || !selectedAssignment || createEvent.isPending}
            onClick={() => handleClockAction('BREAK_END')}
          >
            ▶ Break End
          </Button>
        </div>
      </Card>

      {/* Today's Summary */}
      <Card>
        <h3 className="font-semibold mb-3">Today's Events</h3>
        {dayLoading ? (
          <Skeleton className="h-20 w-full" />
        ) : dayData && dayData.events && dayData.events.length > 0 ? (
          <div className="space-y-2">
            {dayData.events.map((event: any, index: number) => (
              <div key={index} className="flex items-center justify-between py-2 border-b border-gray-100 last:border-0">
                <div className="flex items-center gap-3">
                  <span className="text-lg">
                    {event.type === 'IN' ? '⏰' : event.type === 'OUT' ? '🏁' : event.type === 'BREAK_START' ? '☕' : '▶'}
                  </span>
                  <div>
                    <p className="font-medium">{event.type.replace('_', ' ')}</p>
                    <p className="text-sm text-gray-500">{formatTime(event.server_ts)}</p>
                  </div>
                </div>
                {event.status === 'FLAGGED' && (
                  <Badge variant="red">Flagged</Badge>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-gray-500 text-center py-4">No events recorded today</p>
        )}
      </Card>

      {/* GPS Confirmation Modal */}
      <Modal
        isOpen={showConfirmModal}
        onClose={() => {
          setShowConfirmModal(false);
          setGpsData(null);
          setPendingEventType(null);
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
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={confirmEvent}
              disabled={createEvent.isPending}
            >
              {createEvent.isPending ? 'Recording...' : 'Confirm'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p>
            You are about to record: <strong>{getEventLabel(pendingEventType || 'IN')}</strong>
          </p>

          {gpsData ? (
            <div className="bg-green-50 border border-green-200 rounded-lg p-3">
              <p className="text-sm font-medium text-green-800 mb-1">GPS Captured</p>
              <p className="text-sm text-green-700">
                {gpsData.lat.toFixed(6)}, {gpsData.lng.toFixed(6)}
              </p>
              <p className="text-xs text-green-600 mt-1">
                Accuracy: ±{gpsData.accuracy}m
              </p>
            </div>
          ) : (
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
              <p className="text-sm font-medium text-yellow-800 mb-1">⚠ GPS Not Available</p>
              <p className="text-sm text-yellow-700">
                Proceeding without location will flag this event.
              </p>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
