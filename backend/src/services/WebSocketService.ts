import { WebSocketServer, WebSocket } from 'ws';
import logger from '../config/logger';
import { verifyAccessToken } from '../utils/jwt';
import { platformDb } from '../db';
import { tenantDatabaseRegistry } from '../db/platform-schema';
import { connectionCacheManager } from '../db/connectionManager';
import { eq } from 'drizzle-orm';
import * as schema from '../db/schema';

class WebSocketService {
    private wss: WebSocketServer | null = null;
    private technicianClients: Map<string, Set<WebSocket>> = new Map();
    private heartbeatInterval: NodeJS.Timeout | null = null;

    init(server: any) {
        this.wss = new WebSocketServer({ server });
        
        this.wss.on('connection', async (ws: WebSocket, req: any) => {
            logger.info('🔌 New WebSocket client connection request received');
            (ws as any).isAlive = true;

            try {
                // Parse JWT token from query parameter
                const urlObj = new URL(req.url || '', 'http://localhost');
                const token = urlObj.searchParams.get('token');

                if (!token) {
                    logger.warn('🔌 WebSocket connection rejected: Missing token');
                    ws.close(4001, 'Unauthorized: Missing token');
                    return;
                }

                let decoded;
                try {
                    decoded = verifyAccessToken(token);
                } catch (jwtErr) {
                    logger.warn('🔌 WebSocket connection rejected: Invalid token');
                    ws.close(4002, 'Unauthorized: Invalid token');
                    return;
                }

                if (decoded.role !== 'TECHNICIAN' || decoded.tokenType !== 'access') {
                    logger.warn(`🔌 WebSocket connection rejected: Invalid role (${decoded.role}) or token type`);
                    ws.close(4002, 'Unauthorized: Invalid credentials');
                    return;
                }

                // Resolve tenant database connection
                const registry = await platformDb.query.tenantDatabaseRegistry.findFirst({
                    where: eq(tenantDatabaseRegistry.tenantId, decoded.tenantId),
                });

                if (!registry) {
                    logger.warn(`🔌 WebSocket connection rejected: No DB registry found for tenant ${decoded.tenantId}`);
                    ws.close(4003, 'Unauthorized: Database not registered');
                    return;
                }

                const tenantDb = await connectionCacheManager.getTenantDb(registry);

                // Verify technician exists and is ACTIVE
                const techRecord = await tenantDb.query.technician.findFirst({
                    where: eq(schema.technician.id, decoded.userId)
                });

                if (!techRecord || techRecord.status !== 'ACTIVE') {
                    logger.warn(`🔌 WebSocket connection rejected: Inactive or non-existent technician ${decoded.userId}`);
                    ws.close(4004, 'Unauthorized: Technician is inactive or not found');
                    return;
                }

                const technicianId = techRecord.id;

                // Register socket to technician ID
                let sockets = this.technicianClients.get(technicianId);
                if (!sockets) {
                    sockets = new Set();
                    this.technicianClients.set(technicianId, sockets);
                }
                sockets.add(ws);
                logger.info(`🔌 Registered WebSocket for technician: ${technicianId} (Active tabs/devices: ${sockets.size})`);

                // Send success REGISTER event
                ws.send(JSON.stringify({
                    event: 'REGISTER',
                    data: { success: true, technicianId }
                }));

                ws.on('message', (message: string) => {
                    try {
                        const payload = JSON.parse(message);
                        if (payload.event === 'PING') {
                            ws.send(JSON.stringify({ event: 'PONG' }));
                        }
                    } catch (err) {
                        logger.error('🔌 WebSocket message parsing error:', err);
                    }
                });

                ws.on('pong', () => {
                    (ws as any).isAlive = true;
                });

                ws.on('close', () => {
                    const currentSockets = this.technicianClients.get(technicianId);
                    if (currentSockets) {
                        currentSockets.delete(ws);
                        logger.info(`🔌 WebSocket disconnected for technician: ${technicianId} (Remaining tabs: ${currentSockets.size})`);
                        if (currentSockets.size === 0) {
                            this.technicianClients.delete(technicianId);
                        }
                    }
                });

                ws.on('error', (err) => {
                    logger.error(`🔌 WebSocket error for technician ${technicianId}:`, err);
                });

            } catch (err) {
                logger.error('🔌 WebSocket connection initialization error:', err);
                ws.close(1011, 'Internal Server Error');
            }
        });

        // Initialize Heartbeat cleanup check
        this.heartbeatInterval = setInterval(() => {
            this.technicianClients.forEach((sockets, technicianId) => {
                sockets.forEach((ws: any) => {
                    if (ws.isAlive === false) {
                        logger.info(`🔌 Terminating dead WebSocket connection for technician: ${technicianId}`);
                        ws.terminate();
                        sockets.delete(ws);
                        return;
                    }
                    ws.isAlive = false;
                    ws.ping();
                });
                if (sockets.size === 0) {
                    this.technicianClients.delete(technicianId);
                }
            });
        }, 30000);

        logger.info('🔌 WebSocket Server initialized successfully with JWT auth and heartbeats');
    }

    sendToTechnician(technicianId: string, payload: any) {
        const sockets = this.technicianClients.get(technicianId);
        if (!sockets || sockets.size === 0) return false;

        const message = JSON.stringify(payload);
        sockets.forEach(ws => {
            if (ws.readyState === WebSocket.OPEN) {
                ws.send(message);
            }
        });
        return true;
    }

    broadcast(data: any) {
        if (!this.wss) return;
        const message = JSON.stringify(data);
        this.technicianClients.forEach((sockets) => {
            sockets.forEach(client => {
                if (client.readyState === WebSocket.OPEN) {
                    client.send(message);
                }
            });
        });
    }

    // Help shut down interval cleanly during tests/exit
    close() {
        if (this.heartbeatInterval) {
            clearInterval(this.heartbeatInterval);
        }
    }
}

export default new WebSocketService();
