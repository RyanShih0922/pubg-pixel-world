import { monitor } from './monitor.ts';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { WebSocketServer, type WebSocket } from 'ws';
import type { ClientMessage, ServerMessage } from '../src/shared/types.ts';
import { tikfinityAdapter } from './adapters/tikfinityAdapter.ts';
import { startMockTikFinityServer } from './adapters/mockTikfinityServer.ts';
import { getDb } from './db/database.ts';
import { apiRouter } from './routes/api.ts';
import { runtimeStore } from './state/runtimeStore.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const HOST = process.env.HOST ?? '127.0.0.1';
const PORT = Number(process.env.PORT ?? 3000);
const MOCK_TF_PORT = Number(process.env.MOCK_TIKFINITY_PORT ?? 21214);
const isProd = process.env.NODE_ENV === 'production';
const enableMock = process.env.MOCK_TIKFINITY !== '0';

async function main(): Promise<void> {
  getDb(); // init sqlite
  monitor.start(() => runtimeStore.monitorState());

  const app = express();
  app.use(cors({ origin: true }));
  app.use(express.json({ limit: '2mb' }));
  app.use('/api', apiRouter);

  const server = http.createServer(app);

  if (isProd) {
    const dist = path.join(ROOT, 'dist');
    app.use(express.static(dist));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(dist, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      root: ROOT,
      server: {
        middlewareMode: true,
        hmr: { server },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const url = request.url ?? '';
    if (url === '/ws' || url.startsWith('/ws?')) {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  function send(ws: WebSocket, msg: ServerMessage): void {
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }

  wss.on('connection', (ws) => {
    const unsub = runtimeStore.subscribe((payload) => {
      send(ws, { type: 'snapshot', payload });
    });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as ClientMessage;
        switch (msg.type) {
          case 'subscribe':
            send(ws, { type: 'snapshot', payload: runtimeStore.snapshot() });
            break;
          case 'pause':
            runtimeStore.setPaused(msg.paused);
            break;
          case 'setStreamActive':
            runtimeStore.setStreamActive(msg.active);
            if (msg.active) {
              tikfinityAdapter.start(runtimeStore.settings.tikfinityEndpoint);
            } else {
              tikfinityAdapter.stop();
            }
            break;
          case 'setVictoryStatue':
            runtimeStore.setVictoryStatue(msg.active);
            break;
          case 'clearActive':
            runtimeStore.clearActive();
            break;
          case 'setWorld':
            runtimeStore.setWorld(msg.worldId);
            break;
          case 'updateSettings':
            runtimeStore.updateSettings(msg.settings);
            if (msg.settings.tikfinityEndpoint) {
              tikfinityAdapter.setEndpoint(msg.settings.tikfinityEndpoint);
            }
            break;
          case 'setGiftRules':
            runtimeStore.setGiftRules(msg.rules);
            break;
          case 'assignCharacter':
            runtimeStore.assignCharacter(msg.viewerId, msg.characterId);
            break;
          case 'assignByUsername':
            runtimeStore.assignByUsername(msg.username, msg.characterId);
            break;
          case 'addManualCharacter':
            runtimeStore.addManualCharacter(msg.displayName, msg.characterId, msg.alwaysActive);
            break;
          case 'toggleManualCharacterAlwaysActive':
            runtimeStore.toggleManualCharacterAlwaysActive(msg.id, msg.alwaysActive);
            break;
          case 'removeManualCharacter':
            runtimeStore.removeManualCharacter(msg.id);
            break;
          case 'simulate':
            runtimeStore.simulate(msg.action);
            break;
          case 'setPoseOverride':
            runtimeStore.setPoseOverride(msg.pose);
            break;
          case 'testCarGift':
            runtimeStore.testCarGift(msg.viewerName, msg.vehicleId);
            break;
          case 'testAirdrop':
            runtimeStore.testAirdrop(msg.viewerName);
            break;
          default:
            send(ws, { type: 'error', message: 'Unknown message type' });
        }
      } catch {
        send(ws, { type: 'error', message: 'Invalid JSON message' });
      }
    });

    ws.on('close', () => unsub());
  });

  if (enableMock) {
    startMockTikFinityServer(MOCK_TF_PORT, HOST);
  }

  // 開發預設 Mock 21214；真直播改 Settings → ws://127.0.0.1:21213/
  // 預設待機不自動掃描 TikFinity，等實況主按下「開始直播」才啟動連線
  tikfinityAdapter.stop();

  // 在場估計：定時清掉超過 inactivityMs 未活動的角色（兩分鐘掃一次即可）
  setInterval(() => runtimeStore.sweepInactive(), 2 * 60_000);

  server.listen(PORT, HOST, () => {
    console.log(`[pixel-world] listening on http://${HOST}:${PORT}`);
    console.log(`[pixel-world] overlay  http://${HOST}:${PORT}/overlay`);
    console.log(`[pixel-world] admin    http://${HOST}:${PORT}/admin`);
    if (enableMock) {
      console.log(`[pixel-world] mock TF  ws://${HOST}:${MOCK_TF_PORT}/ (no live needed)`);
    }
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
