/**
 * Geolocation Hook
 */

import { useState, useCallback } from 'react';
import { captureGeolocation, type GeolocationData } from '../utils/geolocation';

export interface UseGeolocationReturn {
  capture: () => Promise<GeolocationData | null>;
  isCapturing: boolean;
  error: string | null;
}

export function useGeolocation(): UseGeolocationReturn {
  const [isCapturing, setIsCapturing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const capture = useCallback(async (): Promise<GeolocationData | null> => {
    setIsCapturing(true);
    setError(null);

    const result = await captureGeolocation();

    setIsCapturing(false);

    if (result.success && result.data) {
      return result.data;
    }

    setError(result.error || 'Failed to capture location');
    return null;
  }, []);

  return { capture, isCapturing, error };
}
