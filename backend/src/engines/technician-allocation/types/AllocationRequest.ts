export interface AllocationRequest {
    bookingId: string;
    strategyType: 'BIDDING' | 'AUTO_ASSIGN' | 'NEAREST' | 'LOWEST_WORKLOAD' | 'HIGHEST_RATED' | 'EMERGENCY';
    latitude?: number | null;
    longitude?: number | null;
    technicianId?: string;
    bidAmount?: number;
}
