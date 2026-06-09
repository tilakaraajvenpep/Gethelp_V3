import { WebSocketServer, WebSocket } from 'ws';
import logger from '../config/logger';

class WebSocketService {
    private wss: WebSocketServer | null = null;
    private clients: Set<WebSocket> = new Set();

    init(server: any) {
        this.wss = new WebSocketServer({ server });
        this.wss.on('connection', (ws: WebSocket) => {
            logger.info('🔌 New WebSocket client connected');
            this.clients.add(ws);

            ws.on('close', () => {
                logger.info('🔌 WebSocket client disconnected');
                this.clients.delete(ws);
            });

            ws.on('error', (err) => {
                logger.error('🔌 WebSocket error:', err);
            });
        });
        logger.info('🔌 WebSocket Server initialized successfully');
    }

    broadcast(data: any) {
        if (!this.wss) return;
        const message = JSON.stringify(data);
        this.clients.forEach(client => {
            if (client.readyState === WebSocket.OPEN) {
                client.send(message);
            }
        });
    }
}

export default new WebSocketService();
