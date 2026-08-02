import http from 'node:http';
import https from 'node:https';
import { Agent as HttpAgent, ClientRequestArgs } from 'node:http';
import { Agent as HttpsAgent } from 'node:https';
import type { Duplex } from 'node:stream';
import type { Socket } from 'node:net';
import { performance } from 'node:perf_hooks';

/**
 * Phase timings captured for a single HTTP request, in milliseconds relative
 * to the moment the request started (`t0`). `null` means "not measurable"
 * (e.g. a keep-alive reused socket never re-runs DNS/connect/TLS).
 */
export interface RequestPhases {
  send: number | null;
  wait: number | null;
  download: number | null;
}

/** Absolute `performance.now()` stamps recorded on the socket by the agent. */
interface SocketTiming {
  dns: number | null;
  connect: number | null;
  ssl: number | null;
}

const SOCKET_TIMING = Symbol('requestlab.socketTiming');

class TimingHttpAgent extends HttpAgent {
  createConnection(options: ClientRequestArgs, callback?: (err: Error | null, stream: Duplex) => void): Duplex | null {
    const socket = super.createConnection(options, callback);
    if (!socket) return null;
    const timing: SocketTiming = { dns: null, connect: null, ssl: null };
    (socket as unknown as Record<symbol, SocketTiming>)[SOCKET_TIMING] = timing;
    (socket as Socket).once('lookup', () => (timing.dns = performance.now()));
    (socket as Socket).once('connect', () => (timing.connect = performance.now()));
    return socket;
  }
}

class TimingHttpsAgent extends HttpsAgent {
  createConnection(options: ClientRequestArgs, callback?: (err: Error | null, stream: Duplex) => void): Duplex | null {
    const socket = super.createConnection(options, callback);
    if (!socket) return null;
    const timing: SocketTiming = { dns: null, connect: null, ssl: null };
    (socket as unknown as Record<symbol, SocketTiming>)[SOCKET_TIMING] = timing;
    (socket as Socket).once('lookup', () => (timing.dns = performance.now()));
    (socket as Socket).once('connect', () => (timing.connect = performance.now()));
    (socket as Socket).once('secureConnect', () => (timing.ssl = performance.now()));
    return socket;
  }
}

/** Fresh agents (no keep-alive) so DNS/TCP/TLS always run and can be timed. */
export function makeTimingAgents(): { httpAgent: HttpAgent; httpsAgent: HttpsAgent } {
  return { httpAgent: new TimingHttpAgent({ keepAlive: false }), httpsAgent: new TimingHttpsAgent({ keepAlive: false }) };
}

/**
 * Wrap `http(s).request` for the duration of a single call to capture the
 * send / wait / download phases. Listeners record time relative to `t0`.
 */
export async function runWithRequestPhases<T>(
  fn: () => Promise<T>
): Promise<{ value: T; phases: RequestPhases; t0: number }> {
  const t0 = performance.now();
  const phases: RequestPhases = { send: null, wait: null, download: null };

  // `http.request` / `https.request` are read-only on the module type; the
  // property is mutable at runtime, so we reassign through a cast and restore
  // it in `finally` to keep concurrent calls stack-safe.
  const mutableHttp = http as unknown as { request: typeof http.request };
  const mutableHttps = https as unknown as { request: typeof https.request };

  const prevHttp = http.request;
  const prevHttps = https.request;

  const wrap = (prev: (...args: any[]) => any) =>
    function (this: unknown, ...args: any[]) {
      const req = prev.apply(this, args) as {
        once(event: string, cb: (...args: unknown[]) => void): unknown;
      };
      req.once('finish', () => (phases.send = performance.now() - t0));
      req.once('response', (res: unknown) => {
        phases.wait = performance.now() - t0;
        (res as { once(event: string, cb: () => void): unknown }).once('end', () =>
          (phases.download = performance.now() - t0 - (phases.wait ?? 0))
        );
      });
      return req;
    };

  mutableHttp.request = wrap(prevHttp) as typeof http.request;
  mutableHttps.request = wrap(prevHttps) as typeof https.request;

  try {
    const value = await fn();
    return { value, phases, t0 };
  } finally {
    mutableHttp.request = prevHttp;
    mutableHttps.request = prevHttps;
  }
}

/** Read DNS / connect / TLS stamps recorded on the response's socket and align them with `t0`. */
export function socketPhases(
  socket: unknown,
  t0: number
): { dns: number | null; connect: number | null; ssl: number | null } {
  const timing = (socket as Record<symbol, SocketTiming> | undefined)?.[SOCKET_TIMING];
  if (!timing) return { dns: null, connect: null, ssl: null };
  const delta = (abs: number | null): number | null => (abs == null ? null : Math.max(0, Math.round(abs - t0)));
  return { dns: delta(timing.dns), connect: delta(timing.connect), ssl: delta(timing.ssl) };
}
