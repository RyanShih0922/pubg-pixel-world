import WebSocket from 'ws';
import { runtimeStore } from '../state/runtimeStore.ts';
import { parseTikFinityMessage } from './tikfinityParser.ts';

const MAX_RAW = 80;

export class TikFinityAdapter {
  private ws: WebSocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private stopped = false;
  private endpoint = 'ws://127.0.0.1:21213/';

  start(endpoint?: string): void {
    this.stopped = false;
    if (endpoint) this.endpoint = endpoint;
    this.connect();
  }

  stop(): void {
    this.stopped = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.ws?.close();
    this.ws = null;
    runtimeStore.setTikfinityStatus('disconnected');
  }

  setEndpoint(endpoint: string): void {
    this.endpoint = endpoint;
    if (!this.stopped) {
      this.ws?.close();
      this.connect();
    }
  }

  private connect(): void {
    if (this.stopped) return;
    runtimeStore.setTikfinityStatus('connecting');

    try {
      const ws = new WebSocket(this.endpoint);
      this.ws = ws;

      ws.on('open', () => {
        runtimeStore.setTikfinityStatus('connected');
        runtimeStore.pushRawEvent({
          at: Date.now(),
          direction: 'system',
          summary: `Connected to ${this.endpoint}`,
        });
      });

      ws.on('message', (buf) => {
        const text = String(buf);
        runtimeStore.pushRawEvent({
          at: Date.now(),
          direction: 'in',
          summary: text.slice(0, 240),
        });

        const parsed = parseTikFinityMessage(text);
        for (const ev of parsed) {
          if (ev.kind === 'gift') {
            runtimeStore.handleGift({ ...ev.gift, simulated: false });
          } else if (ev.kind === 'activity') {
            // TikFinity 不一定會發 member；聊天／按讚／追蹤／分享也可當首次出現
            if (
              ev.source === 'member' ||
              ev.source === 'chat' ||
              ev.source === 'like' ||
              ev.source === 'other'
            ) {
              runtimeStore.handleJoin({
                viewerId: ev.viewerId,
                username: ev.username,
                displayName: ev.displayName,
                simulated: false,
              });
            } else {
              runtimeStore.touchActivity({
                viewerId: ev.viewerId,
                username: ev.username,
                displayName: ev.displayName,
                simulated: false,
              });
            }
          }
        }
      });

      ws.on('close', () => {
        this.ws = null;
        if (this.stopped) {
          runtimeStore.setTikfinityStatus('disconnected');
          return;
        }
        runtimeStore.setTikfinityStatus('disconnected');
        runtimeStore.pushRawEvent({
          at: Date.now(),
          direction: 'system',
          summary: 'TikFinity disconnected — reconnecting…',
        });
        this.scheduleReconnect();
      });

      ws.on('error', () => {
        runtimeStore.setTikfinityStatus('error');
        // close handler will reconnect
      });
    } catch {
      runtimeStore.setTikfinityStatus('error');
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.stopped || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, 2000);
  }
}

export const tikfinityAdapter = new TikFinityAdapter();

// keep MAX_RAW referenced for future trimming docs
void MAX_RAW;
