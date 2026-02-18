/**
 * Geolocation Utility
 * Captures GPS coordinates with accuracy for attendance events.
 */

export interface GeolocationData {
  lat: number;
  lng: number;
  accuracy: number;
}

export interface GeolocationResult {
  success: boolean;
  data?: GeolocationData;
  error?: string;
}

/**
 * Capture geolocation with timeout
 * @param timeoutMs - Timeout in milliseconds (default 10000ms)
 */
export function captureGeolocation(timeoutMs: number = 10000): Promise<GeolocationResult> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve({
        success: false,
        error: 'Geolocation is not supported by this browser'
      });
      return;
    }

    const timeoutId = setTimeout(() => {
      resolve({
        success: false,
        error: 'Geolocation request timed out'
      });
    }, timeoutMs);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        clearTimeout(timeoutId);
        resolve({
          success: true,
          data: {
            // Match backend decimal precision: max_digits=10, decimal_places=7.
            lat: Number(position.coords.latitude.toFixed(7)),
            lng: Number(position.coords.longitude.toFixed(7)),
            accuracy: Math.round(position.coords.accuracy || 0)
          }
        });
      },
      (error) => {
        clearTimeout(timeoutId);
        let errorMsg = 'Unknown error';
        switch (error.code) {
          case error.PERMISSION_DENIED:
            errorMsg = 'Location permission denied';
            break;
          case error.POSITION_UNAVAILABLE:
            errorMsg = 'Location information unavailable';
            break;
          case error.TIMEOUT:
            errorMsg = 'Location request timed out';
            break;
        }
        resolve({
          success: false,
          error: errorMsg
        });
      },
      {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: 0
      }
    );
  });
}

/**
 * Format coordinates for display
 */
export function formatCoordinates(data: GeolocationData): string {
  return `${data.lat.toFixed(6)}, ${data.lng.toFixed(6)} (${data.accuracy}m accuracy)`;
}

/**
 * Check if geolocation accuracy is acceptable (<= 100 meters)
 */
export function isAccuracyAcceptable(data: GeolocationData, maxAccuracy: number = 100): boolean {
  return data.accuracy <= maxAccuracy;
}
