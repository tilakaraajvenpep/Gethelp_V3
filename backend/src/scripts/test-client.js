const http = require('http');
const WebSocket = require('ws');

function getTargets() {
    return new Promise((resolve, reject) => {
        http.get('http://127.0.0.1:9222/json/list', (res) => {
            let data = '';
            res.on('data', (chunk) => data += chunk);
            res.on('end', () => {
                try {
                    resolve(JSON.parse(data));
                } catch (e) {
                    reject(e);
                }
            });
        }).on('error', reject);
    });
}

function evaluate(ws, expression) {
    return new Promise((resolve) => {
        const id = Math.floor(Math.random() * 100000);
        const handler = (data) => {
            const msg = JSON.parse(data.toString());
            if (msg.id === id) {
                ws.removeListener('message', handler);
                resolve(msg.result?.result?.value);
            }
        };
        ws.on('message', handler);
        ws.send(JSON.stringify({
            id,
            method: 'Runtime.evaluate',
            params: { expression }
        }));
    });
}

async function main() {
    try {
        console.log('Fetching targets...');
        const targets = await getTargets();
        
        const target = targets.find(t => t.type === 'page');
        if (!target) {
            console.error('No page target found!');
            process.exit(1);
        }

        console.log('Connecting to target:', target.webSocketDebuggerUrl);
        const ws = new WebSocket(target.webSocketDebuggerUrl);

        ws.on('open', async () => {
            console.log('Connected to CDP!');
            
            // Enable domains
            ws.send(JSON.stringify({ id: 1, method: 'Page.enable' }));
            ws.send(JSON.stringify({ id: 2, method: 'Runtime.enable' }));
            ws.send(JSON.stringify({ id: 3, method: 'Network.enable' }));

            // Navigate to page
            console.log('Navigating to website...');
            ws.send(JSON.stringify({
                id: 4,
                method: 'Page.navigate',
                params: { url: 'http://gog.localhost:3002/' }
            }));
        });

        ws.on('message', (data) => {
            const msg = JSON.parse(data.toString());
            
            if (msg.method === 'Runtime.consoleAPICalled') {
                const args = msg.params.args.map(a => a.value || a.description || JSON.stringify(a));
                console.log(`[CONSOLE ${msg.params.type.toUpperCase()}]:`, ...args);
            }

            if (msg.method === 'Runtime.exceptionThrown') {
                console.error('[EXCEPTION THROWN]:', JSON.stringify(msg.params.exceptionDetails, null, 2));
            }

            if (msg.method === 'Network.loadingFailed') {
                console.error('[NETWORK FAILED]:', msg.params.requestId, msg.params.errorText);
            }
        });

        // Let it run for 7 seconds to load, then evaluate DOM
        setTimeout(async () => {
            console.log('Evaluating DOM...');
            const outerHTML = await evaluate(ws, 'document.body.innerHTML');
            console.log('--- BODY INNER HTML ---');
            console.log(outerHTML);
            console.log('-----------------------');
            ws.close();
            process.exit(0);
        }, 7000);

    } catch (e) {
        console.error('Error:', e);
        process.exit(1);
    }
}

main();
