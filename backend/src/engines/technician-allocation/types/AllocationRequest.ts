export interface AllocationRequest {
    bookingId: string;
    strategyType: 'AUTO_ASSIGN' | 'NEAREST' | 'LOWEST_WORKLOAD' | 'HIGHEST_RATED' | 'EMERGENCY';
    latitude?: number | null;
    longitude?: number | null;
    technicianId?: string;
    excludeTechnicianId?: string;
    attemptedTechnicianIds?: string[];
}

