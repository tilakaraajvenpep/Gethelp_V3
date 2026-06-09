import { platformPool, analyticsPool } from '../src/db';
import { connectionCacheManager } from '../src/db/connectionManager';

// Mock node-cron to prevent background timers from running during tests
jest.mock('node-cron', () => ({
    schedule: jest.fn().mockReturnValue({
        start: jest.fn(),
        stop: jest.fn(),
    }),
}));

// Mock bullmq to prevent Redis connection attempts during tests
jest.mock('bullmq', () => ({
    Queue: jest.fn().mockImplementation(() => ({
        add: jest.fn().mockResolvedValue({}),
        on: jest.fn(),
        close: jest.fn().mockResolvedValue({}),
    })),
    Worker: jest.fn().mockImplementation(() => ({
        on: jest.fn(),
        close: jest.fn().mockResolvedValue({}),
    })),
}));

// Mock express listen to prevent the server from starting automatically on port 3000
jest.mock('express', () => {
    const originalExpress = jest.requireActual('express');
    
    // We create a wrapper around the application instance
    const expressWrapper = () => {
        const app = originalExpress();
        
        // Mock app.listen
        app.listen = jest.fn().mockImplementation((_port, callback) => {
            if (callback) {
                // Execute callback asynchronously to mimic normal behavior
                setTimeout(callback, 0);
            }
            return {
                close: jest.fn().mockImplementation((cb) => {
                    if (cb) setTimeout(cb, 0);
                }),
                on: jest.fn(),
            };
        });
        
        return app;
    };
    
    // Copy static methods/properties of express
    Object.setPrototypeOf(expressWrapper, originalExpress);
    return expressWrapper;
});

// Mock analytics initialization which can connect to databases or raise errors
jest.mock('../src/services/AnalyticsService', () => ({
    AnalyticsService: {
        initialize: jest.fn().mockResolvedValue(true),
    },
}));

afterAll(async () => {
    // Close platform and analytics database pools
    await platformPool.end();
    await analyticsPool.end();
    
    // Close all tenant pools cached in connection cache manager
    await connectionCacheManager.closeAll();
});
