import axios from 'axios';
import logger from '../config/logger';

// ---------------------------------------------------------------------------
// Types & Caches
// ---------------------------------------------------------------------------

interface GeocodeCacheValue {
    latitude: number;
    longitude: number;
    expiresAt: number; // Unix timestamp in ms
}

interface ReverseGeocodeCacheValue {
    address: string;
    expiresAt: number; // Unix timestamp in ms
}

// 24 Hour TTL (86,400,000 ms)
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

const geocodeCache = new Map<string, GeocodeCacheValue>();
const reverseGeocodeCache = new Map<string, ReverseGeocodeCacheValue>();

// Helper to round coordinate to 5 decimal places (~1.1m precision)
function roundCoord(value: number): number {
    return Math.round(value * 100_000) / 100_000;
}

// ---------------------------------------------------------------------------
// Core Geocoder API Wrapper Functions
// ---------------------------------------------------------------------------

/**
 * Geocodes a text address string into coordinates (latitude & longitude)
 * using the Nominatim OpenStreetMap API.
 * Uses a 24-hour cache to avoid redundant API hits.
 */
export async function geocodeAddress(address: string): Promise<{ latitude: number; longitude: number } | null> {
    const normalizedAddress = address.trim().toLowerCase();
    if (!normalizedAddress) return null;

    // Check Cache
    const cached = geocodeCache.get(normalizedAddress);
    if (cached && Date.now() < cached.expiresAt) {
        logger.info(`Geocoding cache hit for address: "${address}" -> (${cached.latitude}, ${cached.longitude})`);
        return { latitude: cached.latitude, longitude: cached.longitude };
    } else if (cached) {
        geocodeCache.delete(normalizedAddress); // Expired
    }

    try {
        logger.info(`Geocoding cache miss. Fetching from Nominatim for: "${address}"`);
        const response = await axios.get('https://nominatim.openstreetmap.org/search', {
            params: {
                format: 'json',
                q: address,
                limit: 1
            },
            headers: {
                'User-Agent': 'GetHelp-Backend-Geocoding'
            },
            timeout: 5000
        });

        const data = response.data;
        if (Array.isArray(data) && data.length > 0) {
            const latitude = parseFloat(data[0].lat);
            const longitude = parseFloat(data[0].lon);

            // Store in Cache
            geocodeCache.set(normalizedAddress, {
                latitude,
                longitude,
                expiresAt: Date.now() + CACHE_TTL_MS
            });

            return { latitude, longitude };
        }

        logger.warn(`No geocoding results found for address: "${address}"`);
        return null;
    } catch (error: any) {
        logger.error(`Geocoding API error for address "${address}":`, error.message || error);
        return null;
    }
}

/**
 * Reverse geocodes coordinates (latitude & longitude) into a human-readable address
 * using the Nominatim OpenStreetMap API.
 * Uses a 24-hour cache to avoid redundant API hits.
 */
export async function reverseGeocodeCoords(lat: number, lng: number): Promise<string | null> {
    const roundedLat = roundCoord(lat);
    const roundedLng = roundCoord(lng);
    const cacheKey = `${roundedLat}:${roundedLng}`;

    // Check Cache
    const cached = reverseGeocodeCache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
        logger.info(`Reverse geocoding cache hit for coordinates: (${roundedLat}, ${roundedLng})`);
        return cached.address;
    } else if (cached) {
        reverseGeocodeCache.delete(cacheKey); // Expired
    }

    try {
        logger.info(`Reverse geocoding cache miss. Fetching from Nominatim for: (${roundedLat}, ${roundedLng})`);
        const response = await axios.get('https://nominatim.openstreetmap.org/reverse', {
            params: {
                format: 'jsonv2',
                lat: roundedLat,
                lon: roundedLng
            },
            headers: {
                'User-Agent': 'GetHelp-Backend-ReverseGeocoding'
            },
            timeout: 5000
        });

        const data = response.data;
        if (data && data.display_name) {
            const address = data.display_name;

            // Store in Cache
            reverseGeocodeCache.set(cacheKey, {
                address,
                expiresAt: Date.now() + CACHE_TTL_MS
            });

            return address;
        }

        logger.warn(`No reverse geocoding results found for coordinates: (${roundedLat}, ${roundedLng})`);
        return null;
    } catch (error: any) {
        logger.error(`Reverse geocoding API error for coordinates (${roundedLat}, ${roundedLng}):`, error.message || error);
        return null;
    }
}
