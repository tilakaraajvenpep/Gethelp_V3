import { v4 as uuidv4 } from 'uuid';

const memoryStore = new Map<string, any>();

/**
 * Generate an idempotency key
 */
export const generateIdempotencyKey = (): string => {
    return uuidv4();
};

/**
 * Check if an idempotency key has been used
 */
export const checkIdempotencyKey = async (key: string): Promise<boolean> => {
    return memoryStore.has(`idempotency:${key}`);
};

/**
 * Store an idempotency key with result
 */
export const storeIdempotencyKey = async (
    key: string,
    result: any,
    _ttlSeconds: number = 86400 // 24 hours
): Promise<void> => {
    memoryStore.set(`idempotency:${key}`, result);
};

/**
 * Get result for an idempotency key
 */
export const getIdempotencyResult = async (key: string): Promise<any | null> => {
    return memoryStore.get(`idempotency:${key}`) || null;
};

/**
 * Delete an idempotency key
 */
export const deleteIdempotencyKey = async (key: string): Promise<void> => {
    memoryStore.delete(`idempotency:${key}`);
};
