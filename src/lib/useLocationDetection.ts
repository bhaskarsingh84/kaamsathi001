import { useCallback, useEffect, useState } from 'react';

export interface DetectedLocation {
  area: string;
  city: string;
  withinServiceRegion: boolean;
  distanceKm?: number;
  lat: number;
  lon: number;
}

export type GeoPermissionState = 'prompt' | 'granted' | 'denied' | 'unsupported';

export function useLocationDetection() {
  const [detecting, setDetecting] = useState(false);
  const [permissionState, setPermissionState] = useState<GeoPermissionState>(() =>
    typeof navigator !== 'undefined' && 'geolocation' in navigator ? 'prompt' : 'unsupported',
  );
  const [detectedLocation, setDetectedLocation] = useState<DetectedLocation | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setPermissionState('unsupported');
      return;
    }
    if ('permissions' in navigator && typeof navigator.permissions.query === 'function') {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((status) => {
          setPermissionState(status.state as GeoPermissionState);
          status.onchange = () => {
            setPermissionState(status.state as GeoPermissionState);
          };
        })
        .catch(() => {
          // Permissions API optional in some browsers
        });
    }
  }, []);

  const detectLocation = useCallback((): Promise<DetectedLocation | null> => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setPermissionState('unsupported');
      setError('Location detection is not supported in this browser.');
      return Promise.resolve(null);
    }

    setDetecting(true);
    setError('');

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          setPermissionState('granted');
          const { latitude, longitude } = position.coords;
          try {
            const res = await fetch(
              `/api/location/reverse?lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}`,
            );
            if (!res.ok) {
              throw new Error('Could not resolve your neighbourhood.');
            }
            const data = (await res.json()) as {
              area: string;
              city: string;
              withinServiceRegion: boolean;
              distanceKm?: number;
            };
            const result: DetectedLocation = {
              area: data.area,
              city: data.city,
              withinServiceRegion: data.withinServiceRegion,
              distanceKm: data.distanceKm,
              lat: latitude,
              lon: longitude,
            };
            setDetectedLocation(result);
            setDetecting(false);
            resolve(result);
          } catch {
            const fallback: DetectedLocation = {
              area: `${latitude.toFixed(3)}, ${longitude.toFixed(3)}`,
              city: 'GPS location',
              withinServiceRegion: false,
              lat: latitude,
              lon: longitude,
            };
            setDetectedLocation(fallback);
            setDetecting(false);
            resolve(fallback);
          }
        },
        (geoErr) => {
          setDetecting(false);
          if (geoErr.code === geoErr.PERMISSION_DENIED) {
            setPermissionState('denied');
            setError('Location permission denied. Enable location access in your browser settings or type your sector manually.');
          } else if (geoErr.code === geoErr.TIMEOUT) {
            setError('Location request timed out. Please try again or enter your sector.');
          } else {
            setError('Unable to detect your location right now. Please enter your sector manually.');
          }
          resolve(null);
        },
        {
          enableHighAccuracy: false,
          timeout: 10000,
          maximumAge: 60000,
        },
      );
    });
  }, []);

  return {
    detecting,
    permissionState,
    detectedLocation,
    error,
    detectLocation,
    clearLocationError: () => setError(''),
  };
}
