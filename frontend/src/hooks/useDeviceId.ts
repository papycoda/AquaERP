/**
 * Device ID Hook
 */

import { useMemo } from 'react';
import { getOrCreateDeviceId } from '../utils/deviceId';

export function useDeviceId(): string {
  return useMemo(() => getOrCreateDeviceId(), []);
}
