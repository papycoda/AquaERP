/**
 * Offline Queue Hook
 */

import { useState, useEffect, useCallback } from 'react';
import {
  addFailedEvent,
  getFailedEventCount,
  getFailedEvents,
  getQueuedEventCount,
  getQueuedEvents,
  isRetryLimitReached,
  removeFailedEvent,
  removeQueuedEvent,
  updateQueuedEvent
} from '../utils/offlineQueue';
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

  const syncQueueState = useCallback(() => {
    setQueuedCount(getQueuedEventCount());
    setFailedCount(getFailedEventCount());
    setFailedEvents(getFailedEvents());
  }, []);

  const flushQueue = useCallback(async () => {
    const queued = getQueuedEvents();
    if (queued.length === 0) return;

    setIsFlushing(true);

    try {
      for (const event of queued) {
        if (isRetryLimitReached(event)) {
          addFailedEvent({
            ...event,
            lastError: event.lastError || 'Retry limit reached'
          });
          removeQueuedEvent(event.id);
          continue;
        }

        try {
          await api.post('/attendance/events/', event.payload);
          removeQueuedEvent(event.id);
        } catch (error) {
          const apiError = error as { response?: { status?: number; data?: { error?: string } } };
          const statusCode = apiError.response?.status;
          const isClientError = typeof statusCode === 'number' && statusCode >= 400 && statusCode < 500;
          const errorMessage = apiError.response?.data?.error || 'Unknown error';

          updateQueuedEvent(event.id, errorMessage);
          const updated = getQueuedEvents().find((queuedEvent) => queuedEvent.id === event.id);

          if (isClientError || (updated && isRetryLimitReached(updated))) {
            addFailedEvent(
              updated || {
                ...event,
                retryCount: event.retryCount + 1,
                lastError: errorMessage
              }
            );
            removeQueuedEvent(event.id);
          }
        }
      }
    } finally {
      syncQueueState();
      setIsFlushing(false);
    }
  }, [syncQueueState]);

  // Update counts when window comes online
  useEffect(() => {
    const handleOnline = () => {
      syncQueueState();
      flushQueue();
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('focus', syncQueueState);

    // Initial flush on mount
    syncQueueState();
    flushQueue();

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('focus', syncQueueState);
    };
  }, [flushQueue, syncQueueState]);

  const discardFailedEvent = useCallback((eventId: string) => {
    removeFailedEvent(eventId);
    syncQueueState();
  }, [syncQueueState]);

  return {
    queuedCount,
    failedCount,
    failedEvents,
    isFlushing,
    flushQueue,
    discardFailedEvent
  };
}
