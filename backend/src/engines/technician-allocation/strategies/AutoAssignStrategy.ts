import { DrizzleTx, db } from '../../../db';
import { booking } from '../../../db/schema';
import { eq } from 'drizzle-orm';
import { IAllocationStrategy } from '../interfaces/IAllocationStrategy';
import { AllocationRequest } from '../types/AllocationRequest';
import { AllocationResponse } from '../types/AllocationResponse';
import { CandidateFinder } from '../utils/CandidateFinder';
import { BookingAssigner } from '../utils/BookingAssigner';
import { config } from '../../../config';

export class AutoAssignStrategy implements IAllocationStrategy {
    async allocate(
        request: AllocationRequest,
        tx?: DrizzleTx
    ): Promise<AllocationResponse> {
        const client = tx || db;

        // 1. Fetch booking
        const bookingRecord = await client.query.booking.findFirst({
            where: eq(booking.id, request.bookingId),
        });

        if (!bookingRecord) {
            return { success: false, technicianId: null, message: 'Booking not found' };
        }

        // 2. Fetch candidates
        const candidates = await CandidateFinder.findCandidates(
            '',
            bookingRecord.serviceId,
            request.latitude !== undefined ? request.latitude : bookingRecord.serviceLatitude,
            request.longitude !== undefined ? request.longitude : bookingRecord.serviceLongitude,
            new Date(bookingRecord.scheduledDate),
            bookingRecord.scheduledTime,
            bookingRecord.id,
            request.excludeTechnicianId,
            client,
            undefined,
            request.attemptedTechnicianIds
        );

        if (candidates.length === 0) {
            return {
                success: false,
                technicianId: null,
                message: 'No available technicians found'
            };
        }

        // 3. Score Candidates based on 4-tier weight system
        // Calculate max workload and max distance among active candidates to normalize properly
        let maxWorkload = 0;
        let maxDistance = config.maxTechnicianDistanceKm || 50;

        for (const c of candidates) {
            if (c.activeBookingsCount > maxWorkload) {
                maxWorkload = c.activeBookingsCount;
            }
            if (c.distance !== 999999 && c.distance > maxDistance) {
                maxDistance = c.distance;
            }
        }

        const scoredCandidates = candidates.map((candidate) => {
            // Distance Score (40%): Lower distance is better. 
            // If coordinate is not matched, distance is 999999 (fallback score 0)
            const distScore = candidate.distance !== 999999 
                ? Math.max(0, 1 - (candidate.distance / maxDistance))
                : 0;

            // Rating Score (30%): Higher rating is better. Rating is 0 to 5.
            const ratingScore = Math.min(5, Math.max(0, candidate.rating)) / 5;

            // Workload Score (20%): Lower active bookings count is better.
            const workloadScore = maxWorkload > 0
                ? 1 - (candidate.activeBookingsCount / maxWorkload)
                : 1;

            // Reliability Score (10%): Higher reliability is better. Range 0 to 100.
            const techReliability = (candidate.technician as any)?.reliabilityScore ?? 100;
            const reliabilityScore = Math.min(100, Math.max(0, techReliability)) / 100;

            // Combine scores with official weights
            const score = (distScore * 0.4) + (ratingScore * 0.3) + (workloadScore * 0.2) + (reliabilityScore * 0.1);

            return {
                ...candidate,
                score,
                scores: {
                    distance: distScore,
                    rating: ratingScore,
                    workload: workloadScore,
                    reliability: reliabilityScore
                }
            };
        });

        // Sort by final score descending, falling back to withinRadius and distance
        scoredCandidates.sort((a, b) => {
            if (Math.abs(b.score - a.score) > 0.0001) {
                return b.score - a.score;
            }
            if (a.withinRadius !== b.withinRadius) {
                return a.withinRadius ? -1 : 1;
            }
            return a.distance - b.distance;
        });

        const bestMatch = scoredCandidates[0];

        // 4. Assign
        const assignResult = await BookingAssigner.assign(
            bookingRecord.id,
            bestMatch.technicianId,
            `Technician assigned automatically via score-based AutoAssign (score: ${bestMatch.score.toFixed(2)})`,
            {
                score: bestMatch.score,
                distance: bestMatch.distance !== 999999 ? bestMatch.distance : null,
                workload: bestMatch.activeBookingsCount,
                rating: bestMatch.rating,
                strategy: 'AUTO_ASSIGN',
            },
            tx
        );

        return {
            success: assignResult.success,
            technicianId: assignResult.success ? bestMatch.technicianId : null,
            message: assignResult.message,
            data: { candidate: bestMatch }
        };
    }
}
