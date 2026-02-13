import { beforeEach, describe, expect, it } from 'vitest';

import {
  MAX_QUEUE_RETRY,
  getQueuedEvents,
  isRetryLimitReached,
  queueEvent,
  validateAttendancePayload
} from './offlineQueue';

describe('offlineQueue', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('rejects invalid queued attendance payloads', () => {
    expect(() =>
      validateAttendancePayload({
        assignment_id: 'not-a-uuid',
        type: 'IN',
        device_id: 'dev-1'
      } as any)
    ).toThrow('Invalid attendance payload for offline queue');
  });

  it('stores and returns valid queued events', () => {
    const event = queueEvent({
      assignment_id: '11111111-1111-1111-1111-111111111111',
      type: 'IN',
      device_id: 'dev-1'
    });

    const queued = getQueuedEvents();
    expect(queued).toHaveLength(1);
    expect(queued[0].id).toBe(event.id);
    expect(queued[0].payload.type).toBe('IN');
  });

  it('drops malformed events from localStorage during load', () => {
    localStorage.setItem(
      'aquaerp_queued_attendance_events',
      JSON.stringify([
        {
          id: 'bad-id',
          payload: { assignment_id: 'bad', type: 'IN', device_id: 'dev-1' },
          timestamp: Date.now(),
          retryCount: 0
        }
      ])
    );

    expect(getQueuedEvents()).toEqual([]);
  });

  it('marks events at retry limit as exhausted', () => {
    expect(
      isRetryLimitReached({
        id: '11111111-1111-1111-1111-111111111111',
        payload: {
          assignment_id: '11111111-1111-1111-1111-111111111111',
          type: 'OUT',
          device_id: 'dev-1'
        },
        timestamp: Date.now(),
        retryCount: MAX_QUEUE_RETRY
      })
    ).toBe(true);
  });
});
