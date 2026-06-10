import { useEffect, useRef, useState } from 'react';
import apiClient from '../api/client';

export type GpsStatus = 'idle' | 'watching' | 'denied' | 'error';

export function useGeolocationPing(technicianId: string | undefined, isActive: boolean) {
    const [gpsStatus, setGpsStatus] = useState<GpsStatus>('idle');
    const [lastPushedAt, setLastPushedAt] = useState<Date | null>(null);
    const [lastCoords, setLastCoords] = useState<{ lat: number; lng: number } | null>(null);

    const lastPushedAtRef = useRef<Date | null>(null);
    const lastCoordsRef = useRef<{ lat: number; lng: number } | null>(null);

    useEffect(() => {
        if (!isActive || !technicianId) {
            setGpsStatus('idle');
            return;
        }

        if (!navigator.geolocation) {
            setGpsStatus('error');
            return;
        }

        setGpsStatus('watching');

        const pushLocation = async (latitude: number, longitude: number) => {
            try {
                await apiClient.patch(`/technicians/${technicianId}/location`, {
                    latitude,
                    longitude,
                });
                const now = new Date();
                lastPushedAtRef.current = now;
                lastCoordsRef.current = { lat: latitude, lng: longitude };
                setLastPushedAt(now);
                setLastCoords({ lat: latitude, lng: longitude });
                setGpsStatus('watching'); // Recover if we were in error state
            } catch (err) {
                console.error('[useGeolocationPing] Failed to push location:', err);
                setGpsStatus('error');
            }
        };

        const successCallback = (position: GeolocationPosition) => {
            const { latitude, longitude } = position.coords;
            const now = new Date();

            const lastPushed = lastPushedAtRef.current;
            const lastVal = lastCoordsRef.current;

            let shouldPush = false;
            if (!lastPushed || !lastVal) {
                shouldPush = true;
            } else {
                const timeDiff = now.getTime() - lastPushed.getTime();
                const minutesDiff = timeDiff / (1000 * 60);

                const latDiff = Math.abs(latitude - lastVal.lat);
                const lngDiff = Math.abs(longitude - lastVal.lng);
                // ~0.0005 degrees is approx 50-55 meters
                const distThreshold = 0.0005;

                if (minutesDiff >= 5 || latDiff > distThreshold || lngDiff > distThreshold) {
                    shouldPush = true;
                }
            }

            if (shouldPush) {
                pushLocation(latitude, longitude);
            } else {
                // Even if we didn't push, we are actively watching and getting updates
                setGpsStatus('watching');
            }
        };

        const errorCallback = (error: GeolocationPositionError) => {
            console.warn('[useGeolocationPing] Geolocation error:', error.code, error.message);
            if (error.code === error.PERMISSION_DENIED) {
                setGpsStatus('denied');
            } else {
                // If it's a timeout or position unavailable, don't immediately set to error if we already have coords, 
                // but let's set it to error so the UI reflects we aren't getting live updates right now.
                setGpsStatus('error');
            }
        };

        const watchId = navigator.geolocation.watchPosition(successCallback, errorCallback, {
            enableHighAccuracy: true,
            maximumAge: 0,
            timeout: 10000,
        });

        return () => {
            navigator.geolocation.clearWatch(watchId);
        };
    }, [technicianId, isActive]);

    return { gpsStatus, lastPushedAt, lastCoords };
}
