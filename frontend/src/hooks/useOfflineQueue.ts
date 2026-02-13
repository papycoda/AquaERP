/**
 * Offline Queue Hook
 */

import { useState, useEffect, useCallback } from 'react';
import { getQueuedEvents, getQueuedEventCount, getFailedEvents, getFailedEventCount } from '../utils/offlineQueue';
import { api } from '../api';
import type { QueuedAttendanceEvent } from '../types';

export interface UseOfflineQueueReturn {
  queuedCount: number;
  failedCount: number;
  failedEvents: QueuedAttendanceEvent[];
  isFlushing: boolean;
  flushQueue: () => Promise<void>;
  discardFailedEvent: (eventId: string) => void;
}

export function useOfflineQueue(): UseOfflineQueueReturn {
  const [queuedCount, setQueuedCount] = useState(getQueuedEventCount());
  const [failedCount, setFailedCount] = useState(getFailedEventCount());
  const [failedEvents, setFailedEvents] = useState<QueuedAttendanceEvent[]>(getFailedEvents());
  const [isFlushing, setIsFlushing] = useState(false);

  // Update counts when window comes online
  useEffect(() => {
    const updateCounts = () => {
      setQueuedCount(getQueuedEventCount());
      setFailedCount(getFailedEventCount());
      setFailedEvents(getFailedEvents());
    };

    const handleOnline = () => {
      updateCounts();
      flushQueue();
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('focus', updateCounts);

    // Initial flush on mount
    updateCounts();
    flushQueue();

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('focus', updateCounts);
    };
  }, []);

  const flushQueue = useCallback(async () => {
    const queued = getQueuedEvents();
    if (queued.length === 0) return;

    setIsFlushing(true);

    for (const event of queued) {
      try {
        await api.post('/attendance/events/', event.payload);

        // Success - remove from queue
        const { removeQueuedEvent } = await import('../utils/offlineQueue');
        removeQueuedEvent(event.id);
      } catch (error) {
        // Failed - add to failed list and stop processing
        const { addFailedEvent, removeQueuedEvent, updateQueuedEvent } = await import('../utils/offlineQueue');
        const apiError = error as { response?: { data?: { error?: string } } };
        updateQueuedEvent(event.id, apiError.response?.data?.error || 'Unknown error');
        addFailedEvent(event);
        removeQueuedEvent(event.id);

        // Stop flushing on 4xx errors (don't retry immediately)
        if (apiError.response && apiError.response.status >= 400 && apiError.response.status < 500) {
          break;
        }
      }
    }

    setQueuedCount(getQueuedEventCount());
    setFailedCount(getFailedEventCount());
    setFailedEvents(getFailedEvents());
    setIsFlushing(false);
  }, []);

  const discardFailedEvent = useCallback((eventId: string) => {
    const { removeFailedEvent } = require('../utils/offlineQueue');
    removeFailedEvent(eventId);
    setFailedCount(getFailedEventCount());
    setFailedEvents(getFailedEvents());
  }, []);

  return {
    queuedCount,
    failedCount,
    failedEvents,
    isFlushing,
    flushQueue,
    discardFailedEvent
  };
}
