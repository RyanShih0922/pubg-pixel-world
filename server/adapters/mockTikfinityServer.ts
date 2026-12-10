import http from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { makeMockTikFinityGift, makeMockTikFinityJoin } from './tikfinityParser.ts';

/**
 * 本機假 TikFinity Events API（預設 21214），協議形狀與真 TikFinity 相同。
 * 無需開播、無需安裝 TikFinity 即可測適配器。
 */
export function startMockTikFinityServer(port = 21214, host = '127.0.0.1'): http.Server {
  const clients = new Set<WebSocket>();
  const server = http.createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<!doctype html>
<html><head><meta charset="utf-8"/><title>Mock TikFinity</title>
<style>
body{font-family:system-ui;background:#111;color:#eee;padding:24px}
button{margin:6px;padding:10px 14px;cursor:pointer}
</style></head><body>
<h1>Mock TikFinity</h1>
<p>WS: ws://${host}:${port}/ — 無需真直播</p>
<button onclick="join()">Join → Mummy</button>
<button onclick="send('Rose',1)">Rose → Mummy</button>
<button onclick="send('Shark',1)">Shark → Shark Hoodie</button>
<button onclick="streak()">Rose streak x5</button>
<script>
async function join(){
  await fetch('/fire',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({kind:'join',nickname:'JoinFan'})});
}
async function send(giftName, diamondCount){
  await fetch('/fire',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({giftName,diamondCount,nickname:'MockFan'})});
}
async function streak(){
  for(let i=1;i<=5;i++){
    await fetch('/fire',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({giftName:'Rose',diamondCount:1,repeatCount:i,repeatEnd:i===5,nickname:'StreakFan',groupId:'streak_demo'})});
  }
}
</script></body></html>`);
      return;
    }

    if (req.method === 'POST' && req.url === '/fire') {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        try {
          const payload = JSON.parse(body || '{}') as {
            kind?: string;
            giftName?: string;
            diamondCount?: number;
            nickname?: string;
            uniqueId?: string;
            repeatCount?: number;
            repeatEnd?: boolean;
            groupId?: string;
          };
          let text: string;
          if (payload.kind === 'join' || payload.kind === 'member') {
            text = makeMockTikFinityJoin({
              uniqueId: payload.uniqueId,
              nickname: payload.nickname,
            });
          } else {
            const msg = makeMockTikFinityGift(payload);
            const obj = JSON.parse(msg) as { data: Record<string, unknown> };
            if (payload.groupId) obj.data.groupId = payload.groupId;
            if (payload.repeatCount != null) obj.data.repeatCount = payload.repeatCount;
            if (payload.repeatEnd != null) obj.data.repeatEnd = payload.repeatEnd;
            text = JSON.stringify(obj);
          }
          for (const c of clients) {
            if (c.readyState === c.OPEN) c.send(text);
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true }));
        } catch (e) {
          res.writeHead(400);
          res.end(String(e));
        }
      });
      return;
    }

    res.writeHead(404);
    res.end('not found');
  });

  const wss = new WebSocketServer({ server, path: '/' });
  wss.on('connection', (ws) => {
    clients.add(ws);
    ws.send(JSON.stringify({ event: 'config', data: { mock: true, port } }));
    ws.on('close', () => clients.delete(ws));
  });

  server.listen(port, host, () => {
    console.log(`[mock-tikfinity] ws://${host}:${port}/`);
    console.log(`[mock-tikfinity] panel http://${host}:${port}/`);
  });

  return server;
}
