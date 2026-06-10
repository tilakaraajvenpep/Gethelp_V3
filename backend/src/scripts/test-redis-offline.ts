import { Queue } from 'bullmq';

async function testOffline(enableOfflineQueue: boolean) {
    console.log(`Testing with enableOfflineQueue = ${enableOfflineQueue}...`);
    const testQueue = new Queue('test-offline-queue-' + Math.random(), {
        connection: {
            host: '127.0.0.1',
            port: 6379,
            enableOfflineQueue,
            connectTimeout: 1000,
        }
    });

    testQueue.on('error', (err) => {
        console.log(`[Queue Error Event] ${err.message}`);
    });

    const startTime = Date.now();
    try {
        await testQueue.add('test-job', { data: 'test' });
        console.log(`Success adding job! took ${Date.now() - startTime}ms`);
    } catch (err: any) {
        console.log(`Failed adding job: ${err.message} (took ${Date.now() - startTime}ms)`);
    } finally {
        await testQueue.close();
    }
}

async function main() {
    // 1. First test with enableOfflineQueue = false
    await testOffline(false);
    
    // We don't test the default (true) because it would hang the script indefinitely.
}

main();
