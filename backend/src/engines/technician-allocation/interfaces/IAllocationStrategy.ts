import { DrizzleClient } from '../../../db';
import { AllocationRequest } from '../types/AllocationRequest';
import { AllocationResponse } from '../types/AllocationResponse';

export interface IAllocationStrategy {
    allocate(
        request: AllocationRequest,
        tx?: DrizzleClient
    ): Promise<AllocationResponse>;
}
