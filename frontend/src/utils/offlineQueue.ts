/**
 * Offline Queue Utility
 * Manages queued attendance events when network is unavailable.
 */

import type { QueuedAttendanceEvent, AttendanceEventCreate } from '../types';

const QUEUE_KEY = 'aquaerp_queued_attendance_events';
const FAILED_KEY = 'aquaerp_failed_attendance_events';

/**
 * Get all queued events
 */
export function getQueuedEvents(): QueuedAttendanceEvent[] {
  try {
    const data = localStorage.getItem(QUEUE_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

/**
 * Add an event to the queue
 */
export function queueEvent(payload: AttendanceEventCreate): QueuedAttendanceEvent {
  const events = getQueuedEvents();
  const queuedEvent: QueuedAttendanceEvent = {
    id: crypto.randomUUID(),
    payload,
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
    events[index].retryCount += 1;
    events[index].lastError = lastError;
    saveQueuedEvents(events);
  }
}

/**
 * Save queued events to localStorage
 */
function saveQueuedEvents(events: QueuedAttendanceEvent[]): void {
  localStorage.setItem(QUEUE_KEY, JSON.stringify(events));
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
  try {
    const data = localStorage.getItem(FAILED_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

/**
 * Add to failed events
 */
export function addFailedEvent(event: QueuedAttendanceEvent): void {
  const events = getFailedEvents();
  events.push(event);
  localStorage.setItem(FAILED_KEY, JSON.stringify(events));
}

/**
 * Remove a failed event
 */
export function removeFailedEvent(eventId: string): void {
  const events = getFailedEvents();
  const filtered = events.filter(e => e.id !== eventId);
  localStorage.setItem(FAILED_KEY, JSON.stringify(filtered));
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
