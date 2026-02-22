/**
 * Offline Queue Utility
 * Manages queued attendance events when network is unavailable.
 */

import { z } from 'zod';
import type { QueuedAttendanceEvent, AttendanceEventCreate } from '../types';

const QUEUE_KEY = 'aquaerp_queued_attendance_events';
const FAILED_KEY = 'aquaerp_failed_attendance_events';
export const MAX_QUEUE_RETRY = 5;

const attendanceEventPayloadSchema = z.object({
  assignment_id: z.string().uuid(),
  type: z.enum(['IN', 'OUT', 'BREAK_START', 'BREAK_END']),
  client_ts: z.string().optional(),
  lat: z.number().min(-90).max(90).optional().nullable(),
  lng: z.number().min(-180).max(180).optional().nullable(),
  accuracy_m: z.number().int().min(0).max(50000).optional().nullable(),
  device_id: z.string().min(1).max(64),
  ip: z.string().max(45).optional().nullable(),
  user_agent: z.string().max(2048).optional().nullable(),
  work_note: z.string().max(5000).optional()
});

const queuedAttendanceEventSchema = z.object({
  id: z.string().uuid(),
  payload: attendanceEventPayloadSchema,
  timestamp: z.number().int().nonnegative(),
  retryCount: z.number().int().min(0),
  lastError: z.string().optional()
});

function saveEvents(key: string, events: QueuedAttendanceEvent[]): void {
  localStorage.setItem(key, JSON.stringify(events));
}

function parseStoredEvents(key: string): QueuedAttendanceEvent[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      return [];
    }

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      localStorage.removeItem(key);
      return [];
    }

    const validEvents: QueuedAttendanceEvent[] = [];
    for (const candidate of parsed) {
      const result = queuedAttendanceEventSchema.safeParse(candidate);
      if (result.success) {
        validEvents.push(result.data);
      }
    }

    if (validEvents.length !== parsed.length) {
      saveEvents(key, validEvents);
    }

    return validEvents;
  } catch {
    localStorage.removeItem(key);
    return [];
  }
}

export function validateAttendancePayload(payload: AttendanceEventCreate): AttendanceEventCreate {
  const result = attendanceEventPayloadSchema.safeParse(payload);
  if (!result.success) {
    throw new Error('Invalid attendance payload for offline queue');
  }
  return result.data;
}

/**
 * Get all queued events
 */
export function getQueuedEvents(): QueuedAttendanceEvent[] {
  return parseStoredEvents(QUEUE_KEY);
}

/**
 * Add an event to the queue
 */
export function queueEvent(payload: AttendanceEventCreate): QueuedAttendanceEvent {
  const safePayload = validateAttendancePayload(payload);
  const events = getQueuedEvents();
  const queuedEvent: QueuedAttendanceEvent = {
    id: crypto.randomUUID(),
    payload: safePayload,
    timestamp: Date.now(),
    retryCount: 0
  };
  events.push(queuedEvent);
  saveQueuedEvents(events);
  return queuedEvent;
}

/**
 * Remove an event from the queue
 */
export function removeQueuedEvent(eventId: string): void {
  const events = getQueuedEvents();
  const filtered = events.filter(e => e.id !== eventId);
  saveQueuedEvents(filtered);
}

/**
 * Update event retry count and error
 */
export function updateQueuedEvent(eventId: string, lastError: string): void {
  const events = getQueuedEvents();
  const index = events.findIndex(e => e.id === eventId);
  if (index !== -1) {
    events[index].retryCount = Math.min(events[index].retryCount + 1, MAX_QUEUE_RETRY);
    events[index].lastError = lastError;
    saveQueuedEvents(events);
  }
}

/**
 * Save queued events to localStorage
 */
function saveQueuedEvents(events: QueuedAttendanceEvent[]): void {
  saveEvents(QUEUE_KEY, events);
}

/**
 * Get queued event count
 */
export function getQueuedEventCount(): number {
  return getQueuedEvents().length;
}

/**
 * Clear all queued events
 */
export function clearQueuedEvents(): void {
  localStorage.removeItem(QUEUE_KEY);
}

// Failed events management

/**
 * Get all failed events
 */
export function getFailedEvents(): QueuedAttendanceEvent[] {
  return parseStoredEvents(FAILED_KEY);
}

/**
 * Add to failed events
 */
export function addFailedEvent(event: QueuedAttendanceEvent): void {
  const validation = queuedAttendanceEventSchema.safeParse(event);
  if (!validation.success) {
    return;
  }

  const events = getFailedEvents();
  const exists = events.some(existing => existing.id === validation.data.id);
  if (exists) {
    return;
  }
  events.push(validation.data);
  saveEvents(FAILED_KEY, events);
}

/**
 * Remove a failed event
 */
export function removeFailedEvent(eventId: string): void {
  const events = getFailedEvents();
  const filtered = events.filter(e => e.id !== eventId);
  saveEvents(FAILED_KEY, filtered);
}

/**
 * Clear all failed events
 */
export function clearFailedEvents(): void {
  localStorage.removeItem(FAILED_KEY);
}

/**
 * Get failed event count
 */
export function getFailedEventCount(): number {
  return getFailedEvents().length;
}

export function isRetryLimitReached(event: QueuedAttendanceEvent): boolean {
  return event.retryCount >= MAX_QUEUE_RETRY;
}
