import { db } from '../../../db';
import { booking, tenant } from '../../../db/schema';
import { eq, and, inArray } from 'drizzle-orm';
import { calculateDistance } from '../../../utils/geolocation';
import { formatDateYYYYMMDD } from '../../../utils/helpers';

// ---------------------------------------------------------------------------
// Types & Interfaces
// ---------------------------------------------------------------------------

/**
 * Per-tenant travel calculation configuration.
 * Loaded from the Tenant.travelConfig JSONB column.
 * All values have sensible urban-India defaults if the tenant has not configured them.
 */
export interface TravelConfig {
    /** Winding road multiplier applied to Haversine straight-line distance. Default: 1.4 */
    roadFactor: number;
    /** Average driving speed (km/h) used to estimate transit time. Default: 30 */
    averageSpeedKmh: number;
    /**
     * Safety padding multiplier applied to the raw transit time estimate.
     * Accounts for parking, minor delays, and estimation error. Default: 1.15
     */
    safetyFactor: number;
    /** Travel buffer (minutes) used when no coordinates are available. Default: 30 */
    fallbackMinutes: number;
    /**
     * Maximum age (minutes) of a GPS fix before it is considered stale and ignored.
     * Default: 10
     */
    gpsFreshnessMinutes: number;
}

/**
 * The origin source that was actually used when resolving the technician's starting location.
 * Included in TravelResult for audit and debugging purposes.
 */
export type OriginSource = 'GPS' | 'PREVIOUS_JOB' | 'HOME' | 'FALLBACK';

/**
 * The result returned by TravelAvailabilityEngine.calculate().
 * Always includes both time and distance so downstream consumers can use either.
 */
export interface TravelResult {
    /** Dynamic travel buffer in minutes. Used for slot conflict and availability checks. */
    travelMinutes: number;
    /**
     * Estimated driving distance in kilometres.
     * null when the FALLBACK source was used (no coordinates available).
     * Available for reimbursement, territory, and analytics features.
     */
    distanceKm: number | null;
    /** Which level of the 4-step location hierarchy was used as the origin. */
    originSource: OriginSource;
}

// ---------------------------------------------------------------------------
// Defaults
// ---------------------------------------------------------------------------

/** System-wide default TravelConfig. Applied when the tenant has no config stored. */
const DEFAULT_TRAVEL_CONFIG: TravelConfig = {
    roadFactor: 1.4,
    averageSpeedKmh: 30,
    safetyFactor: 1.15,
    fallbackMinutes: 30,
    gpsFreshnessMinutes: 10,
};

// ---------------------------------------------------------------------------
// In-Memory Coordinate Cache
// ---------------------------------------------------------------------------

interface CacheEntry {
    result: TravelResult;
    expiresAt: number; // Unix ms timestamp
}

/** In-process cache: avoids recalculating the same origin→destination pair repeatedly. */
const travelCache = new Map<string, CacheEntry>();

const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

/**
 * Round a coordinate value to 5 decimal places (~1.1 m precision).
 * Prevents cache-key explosion caused by GPS floating-point drift.
 */
function roundCoord(value: number): number {
    return Math.round(value * 100_000) / 100_000;
}

function buildCacheKey(lat1: number, lng1: number, lat2: number, lng2: number): string {
    return `${roundCoord(lat1)}:${roundCoord(lng1)}:${roundCoord(lat2)}:${roundCoord(lng2)}`;
}

function getCached(key: string): TravelResult | null {
    const entry = travelCache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
        travelCache.delete(key);
        return null;
    }
    return entry.result;
}

function setCache(key: string, result: TravelResult): void {
    travelCache.set(key, { result, expiresAt: Date.now() + CACHE_TTL_MS });
}

// ---------------------------------------------------------------------------
// Core Engine
// ---------------------------------------------------------------------------

export class TravelAvailabilityEngine {

    // -----------------------------------------------------------------------
    // 1. Load tenant-level configuration
    // -----------------------------------------------------------------------

    /**
     * Loads the TravelConfig for a given tenant from the database.
     * Falls back to DEFAULT_TRAVEL_CONFIG for any missing keys.
     */
    static async loadTravelConfig(tenantId: string): Promise<TravelConfig> {
        try {
            const tenantRecord = await db.query.tenant.findFirst({
                where: eq(tenant.id, tenantId),
                columns: { travelConfig: true },
            });

            const stored = tenantRecord?.travelConfig as Partial<TravelConfig> | null;
            if (!stored) return { ...DEFAULT_TRAVEL_CONFIG };

            return {
                roadFactor:           stored.roadFactor           ?? DEFAULT_TRAVEL_CONFIG.roadFactor,
                averageSpeedKmh:      stored.averageSpeedKmh      ?? DEFAULT_TRAVEL_CONFIG.averageSpeedKmh,
                safetyFactor:         stored.safetyFactor         ?? DEFAULT_TRAVEL_CONFIG.safetyFactor,
                fallbackMinutes:      stored.fallbackMinutes      ?? DEFAULT_TRAVEL_CONFIG.fallbackMinutes,
                gpsFreshnessMinutes:  stored.gpsFreshnessMinutes  ?? DEFAULT_TRAVEL_CONFIG.gpsFreshnessMinutes,
            };
        } catch {
            // If the DB call fails, never block scheduling — use defaults.
            return { ...DEFAULT_TRAVEL_CONFIG };
        }
    }

    // -----------------------------------------------------------------------
    // 2. Resolve technician origin coordinates (4-level hierarchy)
    // -----------------------------------------------------------------------

    /**
     * Resolves the best available starting coordinate for a technician at the
     * time of the requested booking slot, using the following priority chain:
     *
     *   1. Active GPS position  — if reported within gpsFreshnessMinutes
     *   2. Previous job location — the end-location of the last booking on that day
     *   3. Home location         — stored latitude/longitude on the Technician record
     *   4. FALLBACK              — returns null (caller uses fallbackMinutes)
     */
    static async resolveOriginCoordinates(
        tech: {
            id: string;
            latitude: number | null;
            longitude: number | null;
            lastLatitude: number | null;
            lastLongitude: number | null;
            lastLocationAt: string | null;
        },
        scheduledDate: Date,
        scheduledTime: string,
        config: TravelConfig
    ): Promise<{ lat: number; lng: number; source: OriginSource } | { source: 'FALLBACK' }> {

        // --- Priority 1: Active GPS (freshness-guarded) ---
        if (
            tech.lastLatitude !== null &&
            tech.lastLongitude !== null &&
            tech.lastLocationAt !== null
        ) {
            const lastLocationMs = new Date(tech.lastLocationAt).getTime();
            const ageMinutes = (Date.now() - lastLocationMs) / 60_000;

            if (ageMinutes <= config.gpsFreshnessMinutes) {
                return {
                    lat: tech.lastLatitude,
                    lng: tech.lastLongitude,
                    source: 'GPS',
                };
            }
        }

        // --- Priority 2: Previous job on the same day ---
        const dateStr = formatDateYYYYMMDD(scheduledDate);
        const requestedStart = new Date(`${dateStr}T${scheduledTime}:00+05:30`);

        const dayBookings = await db.query.booking.findMany({
            where: and(
                eq(booking.technicianId, tech.id),
                inArray(booking.status, ['ASSIGNED', 'CONFIRMED', 'TECHNICIAN_REACHED', 'IN_PROGRESS', 'COMPLETED'])
            ),
            columns: {
                scheduledDate: true,
                scheduledTime: true,
                serviceLatitude: true,
                serviceLongitude: true,
                baseDuration: true,
                safetyBuffer: true,
                travelBuffer: true,
                reservedUntil: true,
            },
        });

        // Find the booking that ends most recently before the requested slot
        let bestPrecedingEndTime: Date | null = null;
        let precedingLat: number | null = null;
        let precedingLng: number | null = null;

        for (const b of dayBookings) {
            const bDateStr = formatDateYYYYMMDD(b.scheduledDate);
            if (bDateStr !== dateStr) continue;

            const bStart = new Date(`${bDateStr}T${b.scheduledTime}:00+05:30`);
            let bEnd: Date;
            if (b.reservedUntil) {
                bEnd = new Date(b.reservedUntil);
            } else {
                const dur = (b.baseDuration || 60) + (b.safetyBuffer || 0) + (b.travelBuffer || 30);
                bEnd = new Date(bStart.getTime() + dur * 60_000);
            }

            if (bEnd <= requestedStart && b.serviceLatitude !== null && b.serviceLongitude !== null) {
                if (!bestPrecedingEndTime || bEnd > bestPrecedingEndTime) {
                    bestPrecedingEndTime = bEnd;
                    precedingLat = b.serviceLatitude;
                    precedingLng = b.serviceLongitude;
                }
            }
        }

        if (precedingLat !== null && precedingLng !== null) {
            return { lat: precedingLat, lng: precedingLng, source: 'PREVIOUS_JOB' };
        }

        // --- Priority 3: Technician home location ---
        if (tech.latitude !== null && tech.longitude !== null) {
            return { lat: tech.latitude, lng: tech.longitude, source: 'HOME' };
        }

        // --- Priority 4: No coordinates available ---
        return { source: 'FALLBACK' };
    }

    // -----------------------------------------------------------------------
    // 3. Calculate travel result (Haversine + road factor + safety factor)
    // -----------------------------------------------------------------------

    /**
     * Computes the dynamic travel buffer (minutes) and estimated driving distance (km)
     * between an origin and a destination using the Option A geometric approximation.
     *
     * Formula:
     *   estimatedDriveKm = haversineKm × config.roadFactor
     *   transitMins      = (estimatedDriveKm / config.averageSpeedKmh) × 60
     *   dynamicBuffer    = max(10, round(transitMins × config.safetyFactor))
     */
    static computeTravel(
        originLat: number,
        originLng: number,
        destLat: number,
        destLng: number,
        config: TravelConfig,
        source: OriginSource
    ): TravelResult {
        const haversineKm = calculateDistance(originLat, originLng, destLat, destLng);
        const estimatedDriveKm = haversineKm * config.roadFactor;
        const transitMins = (estimatedDriveKm / config.averageSpeedKmh) * 60;
        const dynamicBuffer = Math.max(10, Math.round(transitMins * config.safetyFactor));

        return {
            travelMinutes: dynamicBuffer,
            distanceKm: Math.round(estimatedDriveKm * 100) / 100, // rounded to 2 dp
            originSource: source,
        };
    }

    // -----------------------------------------------------------------------
    // 4. Main entry point
    // -----------------------------------------------------------------------

    /**
     * Primary API. Resolves origin coordinates, checks the cache, computes travel
     * time and distance, and returns a TravelResult with both values.
     *
     * Returns a FALLBACK result (travelMinutes = config.fallbackMinutes, distanceKm = null)
     * when no valid origin coordinates can be resolved.
     *
     * @param tenantId      - Used to load tenant-specific travelConfig
     * @param tech          - Technician record (must include GPS and home coordinate fields)
     * @param destLat       - Customer / booking destination latitude
     * @param destLng       - Customer / booking destination longitude
     * @param scheduledDate - The booking date (used to find preceding jobs)
     * @param scheduledTime - The booking start time in HH:mm format
     */
    static async calculate(
        tenantId: string,
        tech: {
            id: string;
            latitude: number | null;
            longitude: number | null;
            lastLatitude: number | null;
            lastLongitude: number | null;
            lastLocationAt: string | null;
        },
        destLat: number | null,
        destLng: number | null,
        scheduledDate: Date,
        scheduledTime: string
    ): Promise<TravelResult> {
        const config = await TravelAvailabilityEngine.loadTravelConfig(tenantId);

        // If the destination has no coordinates, we cannot compute anything — use fallback
        if (destLat === null || destLng === null) {
            return {
                travelMinutes: config.fallbackMinutes,
                distanceKm: null,
                originSource: 'FALLBACK',
            };
        }

        const origin = await TravelAvailabilityEngine.resolveOriginCoordinates(
            tech,
            scheduledDate,
            scheduledTime,
            config
        );

        if (origin.source === 'FALLBACK') {
            return {
                travelMinutes: config.fallbackMinutes,
                distanceKm: null,
                originSource: 'FALLBACK',
            };
        }

        // Check cache before computing
        const cacheKey = buildCacheKey(origin.lat, origin.lng, destLat, destLng);
        const cached = getCached(cacheKey);
        if (cached) return cached;

        // Compute fresh result
        const result = TravelAvailabilityEngine.computeTravel(
            origin.lat,
            origin.lng,
            destLat,
            destLng,
            config,
            origin.source
        );

        setCache(cacheKey, result);
        return result;
    }
}
