/**
 * Device ID Utility
 * Generates a stable UUID v4 for the device and persists it in localStorage.
 */

const DEVICE_ID_KEY = 'aquaerp_device_id';

export function getOrCreateDeviceId(): string {
  const existing = localStorage.getItem(DEVICE_ID_KEY);
  if (existing) {
    return existing;
  }

  // Generate UUID v4
  const newId = crypto.randomUUID();
  localStorage.setItem(DEVICE_ID_KEY, newId);
  return newId;
}

export function getDeviceId(): string | null {
  return localStorage.getItem(DEVICE_ID_KEY);
}

export function resetDeviceId(): void {
  localStorage.removeItem(DEVICE_ID_KEY);
}
