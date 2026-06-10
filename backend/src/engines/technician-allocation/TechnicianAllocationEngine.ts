import { DrizzleTx } from '../../db';
import { StrategyFactory } from './StrategyFactory';
import { AllocationRequest } from './types/AllocationRequest';
import { AllocationResponse } from './types/AllocationResponse';
import logger from '../../config/logger';

export class TechnicianAllocationEngine {
    /**
     * Entry point to dynamically execute a technician allocation strategy.
     * Optionally runs within an existing Drizzle transaction.
     */
    static async allocate(
        request: AllocationRequest,
        tx?: DrizzleTx
    ): Promise<AllocationResponse> {
        try {
            logger.info(`TechnicianAllocationEngine: Starting allocation for booking ${request.bookingId} using ${request.strategyType} strategy`);
            
            const strategy = StrategyFactory.getStrategy(request.strategyType);
            const response = await strategy.allocate(request, tx);
            
            if (response.success) {
                logger.info(`TechnicianAllocationEngine: Successfully allocated booking ${request.bookingId} to technician ${response.technicianId} via ${request.strategyType}`);
            } else {
                logger.warn(`TechnicianAllocationEngine: Allocation failed for booking ${request.bookingId} via ${request.strategyType}. Reason: ${response.message}`);
            }

            return response;
        } catch (error: any) {
            logger.error(`TechnicianAllocationEngine: Unhandled error during allocation for booking ${request.bookingId} via ${request.strategyType}:`, error);
            return {
                success: false,
                technicianId: null,
                message: error.message || 'Unhandled error during allocation execution'
            };
        }
    }
}
