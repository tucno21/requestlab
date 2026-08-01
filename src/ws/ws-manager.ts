import WebSocket from 'ws';
import { EventEmitter } from 'node:events';

export interface WsManagerEvents {
  open: (requestId: string) => void;
  message: (requestId: string, data: string, binary: boolean) => void;
  close: (requestId: string, code?: number, reason?: string) => void;
  error: (requestId: string, message: string) => void;
}

/**
 * Owns WebSocket connections keyed by a webview-generated requestId so the
 * editor can talk to multiple sockets without leaking them across requests.
 */
export class WsManager {
  private sockets = new Map<string, WebSocket>();
  private emitter = new EventEmitter();

  public on<K extends keyof WsManagerEvents>(event: K, listener: WsManagerEvents[K]): void {
    this.emitter.on(event, listener);
  }

  public connect(requestId: string, url: string, headers: Record<string, string> = {}): void {
    this.close(requestId);
    let ws: WebSocket;
    try {
      ws = new WebSocket(url, { headers });
    } catch (err) {
      this.emit('error', requestId, err instanceof Error ? err.message : String(err));
      return;
    }
    this.sockets.set(requestId, ws);

    ws.on('open', () => this.emit('open', requestId));
    ws.on('message', (data: WebSocket.RawData, isBinary: boolean) => {
      const text = isBinary
        ? (data as Buffer).toString('base64')
        : data.toString();
      this.emit('message', requestId, text, isBinary);
    });
    ws.on('close', (code: number, reason: Buffer) => {
      this.sockets.delete(requestId);
      this.emit('close', requestId, code, reason?.toString() || undefined);
    });
    ws.on('error', (err) => this.emit('error', requestId, err.message));
  }

  public send(requestId: string, payload: string, binary = false): void {
    const ws = this.sockets.get(requestId);
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    if (binary) ws.send(Buffer.from(payload, 'base64'));
    else ws.send(payload);
  }

  public close(requestId: string): void {
    const ws = this.sockets.get(requestId);
    if (!ws) return;
    try {
      ws.terminate();
    } catch {
      /* already closed */
    }
    this.sockets.delete(requestId);
  }

  public isOpen(requestId: string): boolean {
    return this.sockets.get(requestId)?.readyState === WebSocket.OPEN;
  }

  private emit<K extends keyof WsManagerEvents>(event: K, ...args: Parameters<WsManagerEvents[K]>): void {
    this.emitter.emit(event, ...args);
  }
}
