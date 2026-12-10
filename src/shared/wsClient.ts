import type { AppSnapshot, ClientMessage, ServerMessage } from './types';

export type SnapshotHandler = (snapshot: AppSnapshot) => void;

export class RuntimeSocket {
  private ws: WebSocket | null = null;
  private readonly onSnapshot: SnapshotHandler;
  private reconnectTimer: number | null = null;
  private closed = false;

  constructor(onSnapshot: SnapshotHandler) {
    this.onSnapshot = onSnapshot;
  }

  connect(): void {
    this.closed = false;
    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const url = `${proto}://${window.location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.send({ type: 'subscribe' });
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as ServerMessage;
        if (msg.type === 'snapshot') this.onSnapshot(msg.payload);
      } catch {
        // ignore malformed
      }
    };

    ws.onclose = () => {
      this.ws = null;
      if (this.closed) return;
      this.reconnectTimer = window.setTimeout(() => this.connect(), 1200);
    };
  }

  send(msg: ClientMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  dispose(): void {
    this.closed = true;
    if (this.reconnectTimer != null) window.clearTimeout(this.reconnectTimer);
    this.ws?.close();
    this.ws = null;
  }
}
